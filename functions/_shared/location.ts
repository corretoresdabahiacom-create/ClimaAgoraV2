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
// requisição por segundo e cache — por isso o resultado fica guardado em
// memória por coordenada arredondada (~100 m).

import { isUf, stateNameToUf, UF_IBGE_PREFIX } from "./brazilStates";
import { resolveIbgeCode } from "./ibgeMunicipios";

export const NOMINATIM_USER_AGENT = "ClimaAgora/2.0 (+https://climaagorav2.pages.dev)";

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

async function lookup(lat: number, lon: number): Promise<BrLocation | null> {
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
  return { city: parsed.city, state: parsed.state, uf: parsed.uf, ibgeCode, country: parsed.country };
}

export function locate(lat: number, lon: number): Promise<BrLocation | null> {
  const key = `${lat.toFixed(3)},${lon.toFixed(3)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;

  const value = lookup(lat, lon);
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
