// Escolha e ordem das opções da busca de cidades (/api/geocode).
import { normalizeName, stateNameToUf } from "./brazilStates";

const MAX_OPTIONS = 5;

export interface GeocodeOption {
  city: string;
  state: string;
  uf: string | null;
  country: string;
  countryCode: string;
  lat: number;
  lon: number;
}

// Ordena e filtra o que o Open-Meteo devolveu.
export function pickOptions(rawResults: any[], name: string, filter: string | null): GeocodeOption[] {
  const wanted = normalizeName(name);
  let rows: GeocodeOption[] = (Array.isArray(rawResults) ? rawResults : [])
    .filter((r) => r && typeof r.latitude === "number" && typeof r.longitude === "number" && r.name)
    .map((r) => {
      const countryCode = String(r.country_code || "").toUpperCase();
      return {
        city: String(r.name),
        state: r.admin1 ? String(r.admin1) : "",
        uf: countryCode === "BR" ? stateNameToUf(r.admin1) : null,
        country: r.country ? String(r.country) : "",
        countryCode,
        lat: Math.round(r.latitude * 10000) / 10000,
        lon: Math.round(r.longitude * 10000) / 10000,
        _pop: typeof r.population === "number" ? r.population : 0,
        _exact: normalizeName(String(r.name)) === wanted,
      } as GeocodeOption & { _pop: number; _exact: boolean };
    });

  // "Cidade, BA" / "Cidade, Bahia" / "Cidade, Portugal": filtra pelo que
  // veio depois da vírgula. Se o filtro não bater com nada, ignora.
  if (filter) {
    const uf = stateNameToUf(filter);
    const f = normalizeName(filter);
    const filtered = rows.filter((r) =>
      uf ? r.uf === uf : normalizeName(r.state) === f || normalizeName(r.country) === f || r.countryCode === filter.toUpperCase(),
    );
    if (filtered.length) rows = filtered;
  }

  // Brasil primeiro; depois nome exato; depois as maiores cidades. A
  // ordem original do Open-Meteo (relevância) desempata.
  const ranked = rows
    .map((r, i) => ({ r: r as GeocodeOption & { _pop: number; _exact: boolean }, i }))
    .sort((a, b) => {
      const br = Number(b.r.countryCode === "BR") - Number(a.r.countryCode === "BR");
      if (br) return br;
      const ex = Number(b.r._exact) - Number(a.r._exact);
      if (ex) return ex;
      const pop = b.r._pop - a.r._pop;
      if (pop) return pop;
      return a.i - b.i;
    })
    .map(({ r }) => {
      const { _pop, _exact, ...clean } = r;
      return clean as GeocodeOption;
    });

  // Sem repetidos (o Open-Meteo às vezes lista a mesma cidade duas vezes).
  const seen = new Set<string>();
  const out: GeocodeOption[] = [];
  for (const r of ranked) {
    const key = `${normalizeName(r.city)}|${normalizeName(r.state)}|${r.countryCode}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(r);
    if (out.length === MAX_OPTIONS) break;
  }
  return out;
}

