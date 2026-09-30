// Verificação do ID token do Firebase DENTRO do Worker, sem chamar outro
// serviço a cada requisição: confere a assinatura RS256 com as chaves
// públicas do Google (baixadas uma vez e guardadas pelo tempo que o
// próprio Google indica) e as regras oficiais do token:
//   - emissor  https://securetoken.google.com/<projeto>
//   - público  <projeto>
//   - não expirado, emitido no passado, "sub" (uid) presente.
// Documentação: firebase.google.com/docs/auth/admin/verify-id-tokens
// ("Verify ID tokens using a third-party JWT library").

const JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
export const DEFAULT_PROJECT_ID = "climaagora-v2-completo";

export interface VerifiedUser {
  uid: string;
  email: string | null;
  // Quando a pessoa digitou a senha / entrou com o Google pela última vez
  // (segundos). Ações sensíveis, como excluir a conta, exigem que seja
  // recente.
  authTime: number | null;
  emailVerified: boolean;
  // Forma de entrada deste login: "password", "google.com"...
  provider: string | null;
}

let jwksCache: { expiresAt: number; loadedAt: number; keys: Map<string, CryptoKey> } | null = null;
let jwksLoading: Promise<Map<string, CryptoKey>> | null = null;
// Token com "kid" desconhecido e chaves recém-baixadas: não baixa de novo
// antes deste intervalo (evita que tokens inventados façam o servidor
// consultar o Google a cada requisição).
const MIN_RELOAD_MS = 10_000;

function b64urlToBytes(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function b64urlToJson(s: string): any {
  return JSON.parse(new TextDecoder().decode(b64urlToBytes(s)));
}

async function loadKeys(): Promise<Map<string, CryptoKey>> {
  const res = await fetch(JWKS_URL, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`Chaves do Google: ${res.status}`);
  const data: any = await res.json();
  const keys = new Map<string, CryptoKey>();
  for (const jwk of Array.isArray(data?.keys) ? data.keys : []) {
    if (!jwk?.kid || jwk.kty !== "RSA") continue;
    keys.set(
      jwk.kid,
      await crypto.subtle.importKey(
        "jwk",
        { kty: "RSA", n: jwk.n, e: jwk.e, alg: "RS256", ext: true },
        { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
        false,
        ["verify"],
      ),
    );
  }
  const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get("Cache-Control") || "")?.[1] ?? 3600);
  jwksCache = { expiresAt: Date.now() + Math.min(Math.max(maxAge, 300), 86_400) * 1000, loadedAt: Date.now(), keys };
  return keys;
}

async function getKey(kid: string): Promise<CryptoKey | null> {
  const fresh = jwksCache !== null && jwksCache.expiresAt > Date.now();
  if (fresh && jwksCache!.keys.has(kid)) {
    return jwksCache!.keys.get(kid)!;
  }
  if (fresh && Date.now() - jwksCache!.loadedAt < MIN_RELOAD_MS) return null;
  // Chave nova (o Google troca as chaves de tempos em tempos): recarrega.
  if (!jwksLoading) {
    jwksLoading = loadKeys().finally(() => {
      jwksLoading = null;
    });
  }
  try {
    const keys = await jwksLoading;
    return keys.get(kid) ?? null;
  } catch {
    return null;
  }
}

export async function verifyFirebaseIdToken(
  token: string,
  projectId: string = DEFAULT_PROJECT_ID,
  nowSec: number = Math.floor(Date.now() / 1000),
): Promise<VerifiedUser | null> {
  try {
    const parts = token.split(".");
    if (parts.length !== 3 || token.length > 4096) return null;
    const header = b64urlToJson(parts[0]);
    const payload = b64urlToJson(parts[1]);
    if (header?.alg !== "RS256" || typeof header.kid !== "string") return null;
    if (payload?.aud !== projectId) return null;
    if (payload?.iss !== `https://securetoken.google.com/${projectId}`) return null;
    if (typeof payload.sub !== "string" || !payload.sub || payload.sub.length > 128) return null;
    if (typeof payload.exp !== "number" || payload.exp <= nowSec) return null;
    if (typeof payload.iat !== "number" || payload.iat > nowSec + 300) return null;
    if (typeof payload.auth_time === "number" && payload.auth_time > nowSec + 300) return null;

    const key = await getKey(header.kid);
    if (!key) return null;
    const ok = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      key,
      b64urlToBytes(parts[2]),
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
    );
    if (!ok) return null;
    return {
      uid: payload.sub,
      email: typeof payload.email === "string" ? payload.email : null,
      authTime: typeof payload.auth_time === "number" ? payload.auth_time : null,
      emailVerified: payload.email_verified === true,
      provider: typeof payload.firebase?.sign_in_provider === "string" ? payload.firebase.sign_in_provider : null,
    };
  } catch {
    return null;
  }
}
