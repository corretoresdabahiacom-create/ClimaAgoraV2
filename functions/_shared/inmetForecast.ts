// Previsão oficial do INMET (fonte primária de máx/mín diário) a partir
// do código IBGE do município.
//
// Fonte: apiprevmet3.inmet.gov.br/previsao/{codigo}. Formato real,
// conferido em 29/09/2026 (Salvador 2927408, Brasília 5300108, Cocos
// 2908101) — 5 dias, em DOIS formatos:
//   dias 1 e 2: { "DD/MM/AAAA": { manha: {temp_max, temp_min, ...},
//                                 tarde: {...}, noite: {...} } }
//   dias 3 a 5: { "DD/MM/AAAA": { temp_max, temp_min, resumo, ... } }
// A versão anterior só lia o primeiro formato e descartava os dias 3 a 5.
//
// Erros agora são LANÇADOS (rede, HTTP, JSON inválido, nenhum dia útil):
// quem chama decide o que fazer e consegue registrar que o INMET caiu. A
// versão anterior devolvia [] em qualquer falha, e o painel mostrava o
// INMET sempre "no ar".

export interface InmetDaySummary {
  date: string; // YYYY-MM-DD
  tempMax: number;
  tempMin: number;
}

// O INMET derruba ou limita quem não se identifica como navegador (mesmo
// motivo do satélite e do workflow de chuva histórica).
const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36";

const TIMEOUT_MS = 5000;

function num(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return Number(v);
  return null;
}

// Lê o bloco de um município (os dois formatos) -> dias com máx/mín.
export function parseInmetForecast(cityBlock: unknown): InmetDaySummary[] {
  if (!cityBlock || typeof cityBlock !== "object") return [];
  const days: InmetDaySummary[] = [];
  for (const [dateBr, entry] of Object.entries(cityBlock as Record<string, any>)) {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dateBr);
    if (!m || !entry || typeof entry !== "object") continue;
    const date = `${m[3]}-${m[2]}-${m[1]}`;

    const parts = [entry, entry.manha, entry.tarde, entry.noite].filter(
      (p) => p && typeof p === "object",
    );
    const maxes = parts.map((p) => num(p.temp_max)).filter((v): v is number => v !== null);
    const mins = parts.map((p) => num(p.temp_min)).filter((v): v is number => v !== null);
    if (maxes.length === 0 || mins.length === 0) continue;

    const tempMax = Math.max(...maxes);
    const tempMin = Math.min(...mins);
    // Descarta valor fisicamente impossível para o Brasil (dado corrompido).
    if (tempMin > tempMax || tempMax > 50 || tempMin < -20) continue;
    days.push({ date, tempMax, tempMin });
  }
  return days.sort((a, b) => a.date.localeCompare(b.date));
}

export async function fetchInmetForecast(ibgeCode: string): Promise<InmetDaySummary[]> {
  if (!/^\d{7}$/.test(ibgeCode)) throw new Error("Código IBGE inválido.");
  const res = await fetch(`https://apiprevmet3.inmet.gov.br/previsao/${ibgeCode}`, {
    headers: { "User-Agent": BROWSER_UA, Accept: "application/json" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`INMET respondeu ${res.status}.`);
  const data: any = await res.json();
  const days = parseInmetForecast(data?.[ibgeCode]);
  if (days.length === 0) throw new Error("INMET sem previsão para o município.");
  return days;
}
