// Onde fica uma coordenada: cidade, estado, sigla (UF) e código IBGE do
// município. Usado pelo clima (previsão do INMET), pelos alertas e pelo
// card de arboviroses — todos precisam do MESMO município para a mesma
// coordenada, então a lógica mora aqui, uma vez só.
//
// Fonte: Nominatim (OpenStreetMap), com extratags=1. Conferido ao vivo em
// 29/09/2026 para Salvador, Cocos, Cuiabá, São Paulo, Embu das Artes,
// Mossoró e Brasília:
// - address["ISO3166-2-lvl4"] traz a UF ("BR-BA") — sem depender do nome
//   do estado. (O erro antigo: o nome "Bahia" era mandado ao IBGE, que só
//   aceita a sigla, e a previsão do INMET nunca era usada.)
// - extratags["IBGE:GEOCODIGO"] traz o código IBGE do próprio município
//   (ex.: Salvador 2927408). Em Brasília o ponto cai numa região
//   administrativa com código de 11 dígitos (53001080506), cujos 7
//   primeiros são o município (5300108).
// Se a tag faltar, cai no plano B: nome da cidade + UF na API do IBGE.
//
// Política do Nominatim: identificação no User-Agent, no máximo 1
// requisição por segundo e cache. Por isso:
// - o resultado fica guardado por coordenada arredondada (~100 m) em dois
//   níveis: memória desta instância (6 h) e cache da Cloudflare na borda
//   (30 dias, compartilhado entre instâncias do mesmo data center);
// - /api/alerts e /api/health-alerts recebem do app a UF e o código IBGE
//   que o /api/weather já descobriu (locationFromHint) e nem consultam o
//   Nominatim. Resultado: no máximo 1 consulta por abertura do app.

import { isUf, stateNameToUf, UF_IBGE_PREFIX } from "./brazilStates";
import { resolveIbgeCode } from "./ibgeMunicipios";

export const NOMINATIM_USER_AGENT = "ClimaAgora/2.0 (+https://climaagorav2.pages.dev)";
const EDGE_CACHE_PREFIX = "https://cache.climaagora.internal/locate/";
const EDGE_TTL_S = 30 * 86_400;

export interface BrLocation {
  city: string;
  state: string; // nome completo, como o Nominatim devolve ("Bahia")
  uf: string | null; // sigla ("BA"); null fora do Brasil
  ibgeCode: string | null; // 7 dígitos; null se não deu para identificar
  country: string;
}

const TTL_MS = 6 * 3_600_000;
const MAX_ENTRIES = 1000;
const cache = new Map<string, { at: number; value: Promise<BrLocation | null> }>();

// Código IBGE de município válido para a UF: 7 dígitos que começam pelo
// código do estado. Aceita um código mais longo (distrito) e corta.
export function municipioCodeFromTag(tag: unknown, uf: string | null): string | null {
  if (typeof tag !== "string") return null;
  const digits = tag.replace(/\D/g, "");
  if (digits.length < 7) return null;
  const code = digits.slice(0, 7);
  if (uf && UF_IBGE_PREFIX[uf] && !code.startsWith(UF_IBGE_PREFIX[uf])) return null;
  return code;
}

export function parseNominatim(data: any): Omit<BrLocation, "ibgeCode"> & { ibgeFromTag: string | null } {
  const addr = data?.address || {};
  const city = addr.city || addr.town || addr.village || addr.municipality || addr.county || "";
  const state = addr.state || "";
  const iso: string = addr["ISO3166-2-lvl4"] || "";
  const countryCode = String(addr.country_code || "").toLowerCase();
  let uf: string | null = null;
  if (iso.startsWith("BR-") && isUf(iso.slice(3))) uf = iso.slice(3);
  else if (!countryCode || countryCode === "br") uf = stateNameToUf(state);
  return {
    city,
    state,
    uf,
    country: addr.country || (uf ? "Brasil" : ""),
    ibgeFromTag: uf ? municipioCodeFromTag(data?.extratags?.["IBGE:GEOCODIGO"], uf) : null,
  };
}

// Cache da borda (Cloudflare). Fora do Worker (testes) não existe: ignora.
function edgeCache(): Cache | null {
  const c = (globalThis as any).caches?.default;
  return c ? (c as Cache) : null;
}

async function readEdge(key: string): Promise<BrLocation | null> {
  const c = edgeCache();
  if (!c) return null;
  try {
    const hit = await c.match(new Request(EDGE_CACHE_PREFIX + key));
    if (!hit) return null;
    const v: any = await hit.json();
    return v && typeof v.city === "string" ? (v as BrLocation) : null;
  } catch {
    return null;
  }
}

async function writeEdge(key: string, value: BrLocation): Promise<void> {
  const c = edgeCache();
  if (!c) return;
  try {
    await c.put(
      new Request(EDGE_CACHE_PREFIX + key),
      new Response(JSON.stringify(value), {
        headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${EDGE_TTL_S}` },
      }),
    );
  } catch {
    // cache é só economia; nunca atrapalha a resposta
  }
}

async function lookup(lat: number, lon: number, key: string): Promise<BrLocation | null> {
  const cached = await readEdge(key);
  if (cached) return cached;
  const url =
    `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}` +
    `&format=jsonv2&accept-language=pt-BR&zoom=10&addressdetails=1&extratags=1`;
  let data: any;
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": NOMINATIM_USER_AGENT, Accept: "application/json" },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    data = await res.json();
  } catch {
    return null;
  }
  const parsed = parseNominatim(data);
  let ibgeCode = parsed.ibgeFromTag;
  if (!ibgeCode && parsed.uf && parsed.city) {
    ibgeCode = await resolveIbgeCode(parsed.city, parsed.uf);
  }
  const result = { city: parsed.city, state: parsed.state, uf: parsed.uf, ibgeCode, country: parsed.country };
  // Só guarda na borda o que veio completo (cidade e, no Brasil, o código).
  if (result.city && (!result.uf || result.ibgeCode)) await writeEdge(key, result);
  return result;
}

// UF + código IBGE que o app já recebeu do /api/weather para esta mesma
// coordenada. Conferidos (formato e estado batendo com o código) — se não
// baterem, são ignorados e a rota consulta normalmente.
export function locationFromHint(params: URLSearchParams): BrLocation | null {
  const uf = (params.get("uf") || "").toUpperCase();
  const ibge = params.get("ibge") || "";
  if (!isUf(uf) || !/^\d{7}$/.test(ibge) || !ibge.startsWith(UF_IBGE_PREFIX[uf])) return null;
  const city = (params.get("city") || "").slice(0, 80);
  return { city, state: "", uf, ibgeCode: ibge, country: "Brasil" };
}

export function locate(lat: number, lon: number): Promise<BrLocation | null> {
  const key = `${lat.toFixed(3)},${lon.toFixed(3)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;

  const value = lookup(lat, lon, key);
  cache.set(key, { at: Date.now(), value });
  // Falha não fica guardada: a próxima consulta tenta de novo.
  value.then((v) => {
    if (!v) cache.delete(key);
  });
  if (cache.size > MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  return value;
}
