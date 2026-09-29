// Gera um token de acesso OAuth2 do Google a partir de uma Service
// Account (JSON), assinando um JWT com RS256 via Web Crypto API — sem
// depender do SDK "firebase-admin" (que não roda bem no runtime do
// Cloudflare Workers). Esse padrão é a forma documentada e correta de
// autenticar como servidor confiável (bypassa as Security Rules do
// Firestore, e autoriza o envio real de notificações via FCM).

interface ServiceAccount {
  client_email: string;
  private_key: string;
  project_id: string;
}

function base64UrlEncode(data: ArrayBuffer | string): string {
  let bytes: Uint8Array;
  if (typeof data === "string") {
    bytes = new TextEncoder().encode(data);
  } else {
    bytes = new Uint8Array(data);
  }
  let binary = "";
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function importPrivateKey(pem: string): Promise<CryptoKey> {
  const pemContents = pem
    .replace(/-----BEGIN PRIVATE KEY-----/, "")
    .replace(/-----END PRIVATE KEY-----/, "")
    .replace(/\s/g, "");
  const binaryDer = Uint8Array.from(atob(pemContents), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey(
    "pkcs8",
    binaryDer,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
}

// Cache em memória do isolate, UM TOKEN POR CONJUNTO DE ESCOPOS.
//
// Antes havia um único token para tudo: como todas as rotas /api rodam no
// mesmo Worker, o token pedido por uma rota (ex.: Firestore + push, em
// cada consulta de clima) era reaproveitado por outra que precisa de
// outra permissão (ex.: Identity Toolkit, no painel do admin) — e a
// chamada falhava por até 1 hora. Agora a chave do cache é a conta de
// serviço + a lista de escopos, então cada rota recebe um token com
// exatamente as permissões que pediu. Pedidos simultâneos do mesmo
// conjunto compartilham a mesma promessa (um só JWT assinado).
const tokenCache = new Map<string, { token: string; expiresAt: number }>();
const inFlight = new Map<string, Promise<string>>();

export async function getGoogleAccessToken(
  serviceAccountJson: string,
  scopes: string[],
): Promise<string> {
  const sa: ServiceAccount = JSON.parse(serviceAccountJson);
  const key = `${sa.client_email}|${[...new Set(scopes)].sort().join(" ")}`;

  const cached = tokenCache.get(key);
  if (cached && cached.expiresAt > Date.now() + 60_000) {
    return cached.token;
  }
  const pending = inFlight.get(key);
  if (pending) return pending;

  const promise = requestAccessToken(sa, scopes).then(
    (result) => {
      tokenCache.set(key, result);
      inFlight.delete(key);
      return result.token;
    },
    (err) => {
      inFlight.delete(key);
      throw err;
    },
  );
  inFlight.set(key, promise);
  return promise;
}

async function requestAccessToken(
  sa: ServiceAccount,
  scopes: string[],
): Promise<{ token: string; expiresAt: number }> {
  const now = Math.floor(Date.now() / 1000);

  const header = { alg: "RS256", typ: "JWT" };
  const claims = {
    iss: sa.client_email,
    scope: scopes.join(" "),
    aud: "https://oauth2.googleapis.com/token",
    exp: now + 3600,
    iat: now,
  };

  const unsigned = `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(JSON.stringify(claims))}`;
  const key = await importPrivateKey(sa.private_key);
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(unsigned),
  );
  const jwt = `${unsigned}.${base64UrlEncode(signature)}`;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Falha ao obter token do Google: ${res.status} ${body.slice(0, 200)}`);
  }

  const data: any = await res.json();
  if (!data?.access_token) throw new Error("Resposta do Google sem access_token.");
  return { token: data.access_token, expiresAt: Date.now() + Number(data.expires_in ?? 3600) * 1000 };
}

export function getProjectId(serviceAccountJson: string): string {
  const sa: ServiceAccount = JSON.parse(serviceAccountJson);
  return sa.project_id;
}
