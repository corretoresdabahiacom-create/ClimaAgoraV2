// GET /api/inmet-satelite?op=...
//
// Ponte (proxy) para a API pública de imagens de satélite do INMET
// (https://apisat.inmet.gov.br) — a mesma usada pelo site
// inmet-api-front.vercel.app. Operações:
//
//   op=satelites                                   -> [{ sigla, nome }]
//   op=areas&sat=GOES                              -> [{ sigla, nome }]
//   op=parametros&sat=GOES&area=BR                 -> [{ sigla, nome }]
//   op=horas&sat=GOES&area=BR&param=IV             -> [{ data, hora, utc }]
//        (últimas 24h: junta o dia UTC de hoje e o de ontem)
//   op=imagem&sat=GOES&area=BR&param=IV&data=2026-09-29&hora=14:20
//        -> a imagem JPEG em si (não o JSON com base64)
//
// Por que passar pelo nosso servidor em vez de chamar o INMET direto do
// navegador, como o site original faz:
// - O INMET derruba/limita quem não se identifica como navegador
//   (mesmo motivo do workflow de chuva histórica) — aqui mandamos um
//   User-Agent de navegador.
// - A API tem limite de requisições ("You have reached the request
//   limit."). Guardamos no cache da Cloudflare: cada imagem de um
//   horário nunca muda, então é baixada do INMET uma vez só para todos
//   os usuários; as listas ficam alguns minutos em cache.
// - O INMET devolve cada imagem como texto base64 dentro de um JSON
//   (~30% maior). Devolvemos o JPEG binário, que o navegador também
//   consegue guardar em cache.
//
// Horários: a API do INMET trabalha em UTC (a própria imagem diz "UTC").
// Devolvemos também o instante em ISO UTC para o app mostrar no horário
// de Brasília sem ambiguidade.
//
// Nunca inventa imagem: horário sem imagem vira 404 explícito.

interface Env {}

const BASE = "https://apisat.inmet.gov.br";
const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36";

const CODE_RE = /^[A-Za-z0-9]{1,16}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const HOUR_RE = /^\d{2}:\d{2}$/;

class UpstreamError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

function json(body: unknown, status = 200, maxAge = 0): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": maxAge > 0 ? `public, max-age=${maxAge}` : "no-store",
    },
  });
}

// Uma nova tentativa automática quando o INMET falha de leve (queda de
// conexão, tempo esgotado ou erro 5xx) — é comum ele engasgar uma vez e
// responder na seguinte.
async function upstream(path: string): Promise<Response> {
  const once = () =>
    fetch(`${BASE}${path}`, {
      headers: { "User-Agent": BROWSER_UA, Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
  try {
    const res = await once();
    if (res.status < 500) return res;
  } catch {
    // tenta de novo abaixo
  }
  await new Promise((r) => setTimeout(r, 600));
  return once();
}

// Lê a resposta do INMET como JSON, tratando os casos reais observados:
// 204 sem corpo (não há imagem naquele horário) e o texto de limite.
async function readJson(res: Response): Promise<any> {
  if (res.status === 204) return null;
  const text = await res.text();
  if (/request limit/i.test(text)) {
    throw new UpstreamError(429, "Limite de consultas do INMET atingido. Tente de novo em alguns minutos.");
  }
  if (!res.ok) throw new UpstreamError(502, `INMET respondeu ${res.status}.`);
  if (!text.trim()) return null;
  try {
    return JSON.parse(text);
  } catch {
    throw new UpstreamError(502, "Resposta inesperada do INMET.");
  }
}

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

async function listaSimples(path: string): Promise<{ sigla: string; nome: string }[]> {
  const data = await readJson(await upstream(path));
  if (!Array.isArray(data)) return [];
  return data
    .filter((x) => x && typeof x.sigla === "string" && typeof x.nome === "string")
    .map((x) => ({ sigla: x.sigla, nome: x.nome }));
}

async function horas(sat: string, area: string, param: string) {
  const now = new Date();
  const hoje = isoDate(now);
  const ontem = isoDate(new Date(now.getTime() - 86_400_000));
  const [h1, h2] = await Promise.all([
    listaSimples(`/horas/${sat}/${area}/${param}/${hoje}`),
    listaSimples(`/horas/${sat}/${area}/${param}/${ontem}`),
  ]);
  const limite = now.getTime() - 24 * 3_600_000;
  const itens = [
    ...h1.map((h) => ({ data: hoje, hora: h.sigla })),
    ...h2.map((h) => ({ data: ontem, hora: h.sigla })),
  ]
    .filter((h) => HOUR_RE.test(h.hora))
    .map((h) => ({ ...h, utc: `${h.data}T${h.hora}:00Z` }))
    .filter((h) => Date.parse(h.utc) >= limite)
    .sort((a, b) => b.utc.localeCompare(a.utc));
  // Remove duplicados (mesmo instante listado duas vezes).
  return itens.filter((h, i) => i === 0 || h.utc !== itens[i - 1].utc);
}

async function imagem(sat: string, area: string, param: string, data: string, hora: string): Promise<Response> {
  const body = await readJson(await upstream(`/${sat}/${area}/${param}/${data}/${hora}`));
  const b64: unknown = body?.base64;
  if (typeof b64 !== "string" || b64.length < 100) {
    return json({ error: "O INMET não tem imagem publicada para este horário." }, 404, 120);
  }
  const m = /^data:(image\/[a-z]+);base64,(.+)$/s.exec(b64);
  const mime = (m?.[1] ?? "image/jpeg").replace("image/jpg", "image/jpeg");
  const raw = atob(m ? m[2] : b64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return new Response(bytes, {
    headers: {
      "Content-Type": mime,
      // A imagem de um horário já publicado nunca muda.
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Inmet-Hora-UTC": `${data}T${hora}:00Z`,
    },
  });
}

async function handle(url: URL): Promise<Response> {
  const op = url.searchParams.get("op") ?? "";
  const p = (k: string) => url.searchParams.get(k) ?? "";
  const sat = p("sat");
  const area = p("area");
  const param = p("param");

  const bad = (msg: string) => json({ error: msg }, 400);

  switch (op) {
    case "satelites":
      return json(await listaSimples("/satelites"), 200, 3600);
    case "areas":
      if (!CODE_RE.test(sat)) return bad("Satélite inválido.");
      return json(await listaSimples(`/areas/${sat}`), 200, 3600);
    case "parametros":
      if (!CODE_RE.test(sat) || !CODE_RE.test(area)) return bad("Satélite ou área inválidos.");
      return json(await listaSimples(`/parametros/${sat}/${area}`), 200, 3600);
    case "horas":
      if (!CODE_RE.test(sat) || !CODE_RE.test(area) || !CODE_RE.test(param)) return bad("Parâmetros inválidos.");
      return json(await horas(sat, area, param), 200, 120);
    case "imagem": {
      const data = p("data");
      const hora = p("hora");
      if (![sat, area, param].every((x) => CODE_RE.test(x)) || !DATE_RE.test(data) || !HOUR_RE.test(hora)) {
        return bad("Parâmetros inválidos.");
      }
      return imagem(sat, area, param, data, hora);
    }
    default:
      return bad("Operação desconhecida.");
  }
}

// Listas (satélites, áreas, parâmetros, horários) ficam guardadas também
// numa "reserva" de 24 h: se o INMET cair, o card mostra a última lista
// boa (com as imagens que já estão no cache) em vez de um erro.
const RESERVE_SECONDS = 86_400;
const LIST_OPS = new Set(["satelites", "areas", "parametros", "horas"]);

function reserveKey(url: URL): Request {
  const u = new URL(url.toString());
  u.searchParams.set("_reserva", "1");
  return new Request(u.toString(), { method: "GET" });
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const url = new URL(context.request.url);
  url.searchParams.delete("_reserva");
  const cache = (caches as unknown as { default: Cache }).default;
  const cacheKey = new Request(url.toString(), { method: "GET" });
  const isList = LIST_OPS.has(url.searchParams.get("op") ?? "");

  const cached = await cache.match(cacheKey);
  if (cached) return cached;

  let res: Response;
  try {
    res = await handle(url);
  } catch (err) {
    if (isList) {
      const reserve = await cache.match(reserveKey(url));
      if (reserve) {
        return new Response(reserve.body, {
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store",
            "X-Inmet-Reserva": "1",
          },
        });
      }
    }
    if (err instanceof UpstreamError) return json({ error: err.message }, err.status);
    return json({ error: "Não foi possível falar com o INMET agora." }, 502);
  }

  // Só guarda no cache da borda respostas de sucesso (e o 404 de
  // "sem imagem", por pouco tempo — o INMET pode publicar depois).
  if (res.status === 200 || res.status === 404) {
    context.waitUntil(cache.put(cacheKey, res.clone()));
  }
  if (res.status === 200 && isList) {
    const copy = res.clone();
    context.waitUntil(
      copy.text().then((body) =>
        cache.put(
          reserveKey(url),
          new Response(body, {
            headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": `public, max-age=${RESERVE_SECONDS}` },
          }),
        ),
      ),
    );
  }
  return res;
};
