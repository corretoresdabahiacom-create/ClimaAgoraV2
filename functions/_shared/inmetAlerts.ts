// Alertas meteorológicos OFICIAIS do INMET — usados pelo card de alertas
// (/api/alerts) e pelo verificador que envia push
// (/api/check-and-notify-alerts).
//
// Fonte principal: apiprevmet3.inmet.gov.br/avisos/ativos — a API do
// próprio INMET. Uma chamada traz TODOS os avisos ativos do Brasil
// ("hoje" e "futuro"), cada um com a lista de municípios (códigos IBGE).
// Conferido em 29/09/2026: 6 avisos hoje, 8 futuros; os ids são os mesmos
// que o radarmeteorologico.com.br (intermediário usado antes) republica.
//
// Plano B: se a API do INMET falhar, o radarmeteorologico.com.br (que
// republica os mesmos avisos, por estado).
//
// Nunca mais "falha = nenhum alerta": quando nenhuma das duas responde, o
// resultado diz available=false e o app avisa que não conseguiu verificar.

import { locate, type BrLocation } from "./location";

const INMET_URL = "https://apiprevmet3.inmet.gov.br/avisos/ativos";
const RADAR_BASE = "https://radarmeteorologico.com.br/api/v1";
export const INMET_ALERTS_PAGE = "https://alertas2.inmet.gov.br";

// O INMET derruba ou limita quem não se identifica como navegador.
const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36";

const CACHE_MS = 5 * 60_000;
const FAIL_CACHE_MS = 30_000;

export interface InmetAlertResult {
  id: string;
  event: string;
  severity: string;
  level: number; // 1 Perigo Potencial (amarelo), 2 Perigo (laranja), 3 Grande Perigo (vermelho)
  description: string;
  instructions: string;
  startsAt: string | null; // ISO com fuso de Brasília; null se o aviso não trouxer
  endsAt: string | null;
  future: boolean; // começa depois de agora
  source: "INMET";
  sourceUrl: string;
}

export interface AlertsLookup {
  available: boolean; // false = não foi possível verificar (fonte fora do ar)
  alerts: InmetAlertResult[];
  via: "inmet" | "radarmeteorologico" | null;
}

// Aviso normalizado, com os municípios atingidos.
export interface NormalizedAlert extends Omit<InmetAlertResult, "future"> {
  geocodes: Set<number>;
}

// "2026-09-29 10:00" (horário de Brasília) -> ISO. Sem data -> null
// (antes virava "agora", uma hora inventada).
export function brtToIso(s: unknown): string | null {
  if (typeof s !== "string") return null;
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/.exec(s.trim());
  return m ? `${m[1]}T${m[2]}:00-03:00` : null;
}

function levelFrom(idSeveridade: unknown, severidade: unknown): number {
  if (idSeveridade === 8) return 3;
  if (idSeveridade === 7) return 2;
  if (idSeveridade === 6) return 1;
  const s = String(severidade ?? "").toLowerCase();
  if (s.includes("grande")) return 3;
  if (s.includes("perigo") && !s.includes("potencial")) return 2;
  return 1;
}

const joinText = (v: unknown) => (Array.isArray(v) ? v.map(String).join(" ").trim() : typeof v === "string" ? v.trim() : "");

export function normalizeInmet(data: any): NormalizedAlert[] {
  const list: any[] = [...(Array.isArray(data?.hoje) ? data.hoje : []), ...(Array.isArray(data?.futuro) ? data.futuro : [])];
  const byId = new Map<string, NormalizedAlert>();
  for (const a of list) {
    if (!a || a.encerrado === true || a.id == null) continue;
    const id = String(a.id);
    if (byId.has(id)) continue; // o mesmo aviso pode vir em "hoje" e "futuro"
    const geocodes = new Set(
      String(a.geocodes ?? "")
        .split(",")
        .map((g) => Number(g.trim()))
        .filter((n) => Number.isInteger(n) && n > 1_000_000),
    );
    byId.set(id, {
      id,
      event: String(a.descricao ?? "Aviso meteorológico"),
      severity: String(a.severidade ?? ""),
      level: levelFrom(a.id_severidade, a.severidade),
      description: joinText(a.riscos),
      instructions: joinText(a.instrucoes),
      startsAt: brtToIso(a.inicio),
      endsAt: brtToIso(a.fim),
      source: "INMET",
      sourceUrl: INMET_ALERTS_PAGE,
      geocodes,
    });
  }
  return [...byId.values()];
}

export function normalizeRadar(data: any): NormalizedAlert[] {
  const list: any[] = Array.isArray(data?.alertas) ? data.alertas : [];
  return list
    .filter((a) => a && a.id != null)
    .map((a) => ({
      id: String(a.id),
      event: String(a.evento ?? "Aviso meteorológico"),
      severity: String(a.severidade ?? ""),
      level: [1, 2, 3].includes(a.nivel) ? a.nivel : levelFrom(null, a.severidade),
      description: joinText(a.riscos),
      instructions: joinText(a.instrucoes),
      startsAt: brtToIso(a.inicio),
      endsAt: brtToIso(a.fim),
      source: "INMET" as const,
      sourceUrl: INMET_ALERTS_PAGE,
      geocodes: new Set((Array.isArray(a.geocodes) ? a.geocodes : []).map(Number).filter(Number.isInteger)),
    }));
}

// ---------------------------------------------------------------------
// Busca com cache (5 min em memória + cache da Cloudflare)
// ---------------------------------------------------------------------
let officialCache: { at: number; ok: boolean; value: Promise<NormalizedAlert[] | null> } | null = null;

async function loadOfficial(): Promise<NormalizedAlert[] | null> {
  try {
    const res = await fetch(INMET_URL, {
      headers: { "User-Agent": BROWSER_UA, Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
      cf: { cacheTtl: 300, cacheEverything: true },
    } as RequestInit);
    if (!res.ok) return null;
    const data: any = await res.json();
    if (!data || (!Array.isArray(data.hoje) && !Array.isArray(data.futuro))) return null;
    return normalizeInmet(data);
  } catch {
    return null;
  }
}

// Todos os avisos ativos do Brasil, direto do INMET (null = INMET fora).
export function getOfficialAlerts(): Promise<NormalizedAlert[] | null> {
  const now = Date.now();
  if (officialCache && now - officialCache.at < (officialCache.ok ? CACHE_MS : FAIL_CACHE_MS)) {
    return officialCache.value;
  }
  const value = loadOfficial();
  const entry = { at: now, ok: true, value };
  officialCache = entry;
  value.then((v) => {
    if (!v) entry.ok = false;
  });
  return value;
}

const radarCache = new Map<string, { at: number; value: Promise<NormalizedAlert[] | null> }>();

export function getRadarAlerts(uf: string): Promise<NormalizedAlert[] | null> {
  const hit = radarCache.get(uf);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  const value = (async () => {
    try {
      const res = await fetch(`${RADAR_BASE}/alertas?uf=${encodeURIComponent(uf)}`, {
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return null;
      return normalizeRadar(await res.json());
    } catch {
      return null;
    }
  })();
  radarCache.set(uf, { at: Date.now(), value });
  value.then((v) => {
    if (!v) radarCache.delete(uf);
  });
  return value;
}

// Avisos que valem para um município, sem os já encerrados, em ordem de
// início (e os mais graves primeiro no mesmo horário).
export function alertsForGeocode(all: NormalizedAlert[], geocode: number, nowMs = Date.now()): InmetAlertResult[] {
  return all
    .filter((a) => a.geocodes.has(geocode))
    .filter((a) => !a.endsAt || Date.parse(a.endsAt) >= nowMs)
    .map(({ geocodes, ...rest }) => ({ ...rest, future: !!rest.startsAt && Date.parse(rest.startsAt) > nowMs }))
    .sort((a, b) => {
      const sa = a.startsAt ? Date.parse(a.startsAt) : 0;
      const sb = b.startsAt ? Date.parse(b.startsAt) : 0;
      return sa - sb || b.level - a.level;
    });
}

export async function fetchInmetAlertsForCoords(
  lat: number,
  lon: number,
  known: BrLocation | null = null,
): Promise<AlertsLookup> {
  // Mesmo município (UF + código IBGE) usado pelo clima e pelo card de
  // arboviroses — a lógica única fica em functions/_shared/location.ts.
  // Se o app já mandou UF + código (known), nem consulta o mapa.
  const location = known ?? (await locate(lat, lon));
  if (!location) return { available: false, alerts: [], via: null };
  // Fora do Brasil: não há aviso do INMET a verificar (não é falha).
  if (!location.uf) return { available: true, alerts: [], via: null };
  if (!location.ibgeCode) return { available: false, alerts: [], via: null };
  const code = Number(location.ibgeCode);

  const official = await getOfficialAlerts();
  if (official) return { available: true, alerts: alertsForGeocode(official, code), via: "inmet" };

  const radar = await getRadarAlerts(location.uf);
  if (radar) return { available: true, alerts: alertsForGeocode(radar, code), via: "radarmeteorologico" };

  return { available: false, alerts: [], via: null };
}
