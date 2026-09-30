// Geografia da maré: distância até o litoral e nome/UF das estações.
//
// Litoral do Brasil (Natural Earth 1:50m, domínio público), como lista
// plana [lat, lon, lat, lon, ...]; sem a margem da Lagoa dos Patos (que
// quase não tem maré astronômica). Usado só para saber se a cidade fica
// perto do mar.
import brazilCoast from "./brazilCoast.json";

// Regras (auditoria): maré só faz sentido perto do mar. Cidade a mais de
// COAST_MAX_KM do litoral não mostra o card; estação de referência longe
// demais também não. Entre STATION_NEAR_KM e STATION_MAX_KM o card avisa
// que os horários são aproximados.
export const COAST_MAX_KM = 80;
export const STATION_NEAR_KM = 150;
export const STATION_MAX_KM = 300;

// Nome e UF de cada estação para mostrar na tela (o banco traz nomes em
// inglês/sem acento, como "Salvador USCGS" e "Fer-de-Noronha").
const STATION_INFO: Record<string, { name: string; uf: string }> = {
  belem: { name: "Belém", uf: "PA" },
  cananeia: { name: "Cananéia", uf: "SP" },
  canavieiras: { name: "Canavieiras", uf: "BA" },
  fer_de_noronha: { name: "Fernando de Noronha", uf: "PE" },
  fortaleza: { name: "Fortaleza", uf: "CE" },
  ilha_fiscal_rj: { name: "Ilha Fiscal (Rio de Janeiro)", uf: "RJ" },
  imbituba: { name: "Imbituba", uf: "SC" },
  luis_correia: { name: "Luís Correia", uf: "PI" },
  macae: { name: "Macaé", uf: "RJ" },
  madeira: { name: "Porto da Madeira (São Luís)", uf: "MA" },
  natal: { name: "Natal", uf: "RN" },
  peter_and_paul_rocks: { name: "Arquipélago de São Pedro e São Paulo", uf: "PE" },
  recife: { name: "Recife", uf: "PE" },
  rio_de_janeiro: { name: "Rio de Janeiro", uf: "RJ" },
  rio_grande: { name: "Rio Grande", uf: "RS" },
  salvador: { name: "Salvador", uf: "BA" },
  santana: { name: "Santana", uf: "AP" },
  suape: { name: "Suape", uf: "PE" },
  termisa: { name: "Terminal Termisa (Areia Branca)", uf: "RN" },
  ubatuba: { name: "Ubatuba", uf: "SP" },
};

export function stationInfo(id: string): { name: string; uf: string } | null {
  // "ticon/salvador_uscgs-708-bra-uhslc_fd" -> "salvador"
  const slug = id.replace(/^ticon\//, "").split("-")[0].replace(/_(uscgs|cg|ssn)$/, "");
  return STATION_INFO[slug] ?? null;
}

const toRad = (d: number) => (d * Math.PI) / 180;
export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const a =
    Math.sin(toRad(lat2 - lat1) / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(toRad(lon2 - lon1) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function coastDistanceKm(lat: number, lon: number): number {
  const pts = brazilCoast as number[];
  let min = Infinity;
  for (let i = 0; i < pts.length; i += 2) {
    // atalho barato: só calcula a distância real de quem está perto
    if (Math.abs(pts[i] - lat) > 3 || Math.abs(pts[i + 1] - lon) > 3) continue;
    const d = distanceKm(lat, lon, pts[i], pts[i + 1]);
    if (d < min) min = d;
  }
  return min;
}

