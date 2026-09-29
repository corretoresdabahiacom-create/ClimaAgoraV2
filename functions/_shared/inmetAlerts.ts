// Lógica compartilhada de busca de alertas do INMET — usada tanto por
// /api/alerts (consulta sob demanda, quando o usuário abre o app)
// quanto por /api/check-and-notify-alerts (verificação periódica para
// disparar notificações push).

import { locate } from "./location";

const RADAR_BASE = "https://radarmeteorologico.com.br/api/v1";

export interface InmetAlertResult {
  id: string;
  event: string;
  severity: string;
  level: number;
  description: string;
  instructions: string;
  startsAt: string;
  endsAt: string;
  source: "INMET";
  sourceUrl: string;
}

function toIso(inmetDate: string): string {
  if (!inmetDate) return new Date().toISOString();
  return inmetDate.replace(" ", "T") + ":00-03:00";
}

export async function fetchInmetAlertsForCoords(
  lat: number,
  lon: number,
): Promise<InmetAlertResult[]> {
  // Mesmo município (UF + código IBGE) usado pelo clima e pelo card de
  // arboviroses — a lógica única fica em functions/_shared/location.ts.
  const location = await locate(lat, lon);
  const uf = location?.uf;
  const ibgeCode = location?.ibgeCode ? Number(location.ibgeCode) : null;
  if (!uf || !ibgeCode) return [];

  try {
    const res = await fetch(`${RADAR_BASE}/alertas?uf=${uf}`);
    if (!res.ok) return [];
    const data: any = await res.json();
    const raw: any[] = data?.alertas || [];
    const matched = raw.filter((a) => Array.isArray(a.geocodes) && a.geocodes.includes(ibgeCode));

    return matched.map((a) => ({
      id: String(a.id),
      event: a.evento,
      severity: a.severidade,
      level: a.nivel,
      description: Array.isArray(a.riscos) ? a.riscos.join(" ") : "",
      instructions: Array.isArray(a.instrucoes) ? a.instrucoes.join(" ") : "",
      startsAt: toIso(a.inicio),
      endsAt: toIso(a.fim),
      source: "INMET" as const,
      sourceUrl: a.url,
    }));
  } catch {
    return [];
  }
}
