// Correspondência oficial entre nome completo do estado (retornado pelo
// Nominatim) e sua sigla UF (exigida pela API de alertas do INMET).
export const STATE_NAME_TO_UF: Record<string, string> = {
  acre: "AC",
  alagoas: "AL",
  amapá: "AP",
  amapa: "AP",
  amazonas: "AM",
  bahia: "BA",
  ceará: "CE",
  ceara: "CE",
  "distrito federal": "DF",
  "espírito santo": "ES",
  "espirito santo": "ES",
  goiás: "GO",
  goias: "GO",
  maranhão: "MA",
  maranhao: "MA",
  "mato grosso": "MT",
  "mato grosso do sul": "MS",
  "minas gerais": "MG",
  pará: "PA",
  para: "PA",
  paraíba: "PB",
  paraiba: "PB",
  paraná: "PR",
  parana: "PR",
  pernambuco: "PE",
  piauí: "PI",
  piaui: "PI",
  "rio de janeiro": "RJ",
  "rio grande do norte": "RN",
  "rio grande do sul": "RS",
  rondônia: "RO",
  rondonia: "RO",
  roraima: "RR",
  "santa catarina": "SC",
  "são paulo": "SP",
  "sao paulo": "SP",
  sergipe: "SE",
  tocantins: "TO",
};

// Minúsculas, sem acentos e com espaços simples — "São  Paulo" e
// "sao paulo" viram a mesma chave.
export function normalizeName(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’'`´]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

const NORMALIZED_STATE_TO_UF: Record<string, string> = Object.fromEntries(
  Object.entries(STATE_NAME_TO_UF).map(([name, uf]) => [normalizeName(name), uf]),
);

// Código IBGE de cada estado: os 2 primeiros dígitos do código de
// qualquer município dele (ex.: Salvador 2927408 -> 29 = BA).
export const UF_IBGE_PREFIX: Record<string, string> = {
  RO: "11", AC: "12", AM: "13", RR: "14", PA: "15", AP: "16", TO: "17",
  MA: "21", PI: "22", CE: "23", RN: "24", PB: "25", PE: "26", AL: "27", SE: "28", BA: "29",
  MG: "31", ES: "32", RJ: "33", SP: "35",
  PR: "41", SC: "42", RS: "43",
  MS: "50", MT: "51", GO: "52", DF: "53",
};

export function isUf(value: string | undefined | null): value is string {
  return !!value && Object.prototype.hasOwnProperty.call(UF_IBGE_PREFIX, value);
}

// Aceita o nome completo ("Bahia", com ou sem acento) ou a própria sigla
// ("BA"). Devolve null se não reconhecer.
export function stateNameToUf(fullName: string | undefined | null): string | null {
  if (!fullName) return null;
  const upper = fullName.trim().toUpperCase();
  if (isUf(upper)) return upper;
  return NORMALIZED_STATE_TO_UF[normalizeName(fullName)] ?? null;
}
