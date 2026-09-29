// Resolve o código IBGE (7 dígitos) de um município a partir do nome e
// da sigla do estado, usando a API pública oficial do IBGE. É o plano B
// de functions/_shared/location.ts: o normal é o código já vir do
// OpenStreetMap (tag IBGE:GEOCODIGO); este caminho só é usado quando a
// tag não existe para aquele ponto.
//
// Fonte: servicodados.ibge.gov.br/api/v1/localidades/estados/{UF}/municipios
// (conferido em 29/09/2026: com "BA" devolve os municípios; com o nome
// "Bahia" devolve [] — por isso esta função exige a SIGLA.)

import { isUf, normalizeName } from "./brazilStates";

interface Municipio {
  id: number;
  nome: string;
}

// A lista de um estado não muda: fica em memória no isolate e também no
// cache da Cloudflare (cacheTtl), para não baixar ~180 KB a cada consulta.
const listCache = new Map<string, Promise<Municipio[]>>();

function fetchWithTimeout(url: string, ms: number, init: RequestInit = {}): Promise<Response> {
  return fetch(url, { ...init, signal: AbortSignal.timeout(ms) });
}

async function loadMunicipios(uf: string): Promise<Municipio[]> {
  const res = await fetchWithTimeout(
    `https://servicodados.ibge.gov.br/api/v1/localidades/estados/${uf}/municipios`,
    5000,
    { cf: { cacheTtl: 86_400, cacheEverything: true } } as RequestInit,
  );
  if (!res.ok) throw new Error(`IBGE respondeu ${res.status}`);
  const list: unknown = await res.json();
  if (!Array.isArray(list) || list.length === 0) throw new Error("IBGE devolveu lista vazia");
  return list
    .filter((m: any) => m && typeof m.id === "number" && typeof m.nome === "string")
    .map((m: any) => ({ id: m.id, nome: m.nome }));
}

function getMunicipios(uf: string): Promise<Municipio[]> {
  let p = listCache.get(uf);
  if (!p) {
    p = loadMunicipios(uf);
    listCache.set(uf, p);
    // Falhou? Tira do cache para a próxima chamada tentar de novo.
    p.catch(() => listCache.delete(uf));
  }
  return p;
}

// Escolhe o município pelo nome:
// 1. igual, ignorando maiúsculas, acentos e espaços ("Mossoro" = "Mossoró");
// 2. se não houver, aceita UMA correspondência parcial — só quando ela é
//    única no estado (evita "São José" cair em "São José dos Campos").
export function pickMunicipio(list: Municipio[], city: string): Municipio | null {
  const target = normalizeName(city);
  if (!target) return null;
  const withNorm = list.map((m) => ({ m, n: normalizeName(m.nome) }));

  const exact = withNorm.filter((x) => x.n === target);
  if (exact.length === 1) return exact[0].m;

  const partial = withNorm.filter((x) => x.n.includes(target) || target.includes(x.n));
  if (partial.length === 1) return partial[0].m;
  return null;
}

export async function resolveIbgeCode(city: string, uf: string): Promise<string | null> {
  if (!city || !isUf(uf)) return null;
  try {
    const list = await getMunicipios(uf);
    const found = pickMunicipio(list, city);
    return found ? String(found.id) : null;
  } catch {
    return null;
  }
}
