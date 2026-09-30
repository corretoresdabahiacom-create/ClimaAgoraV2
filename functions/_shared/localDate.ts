// "Hoje" na cidade, não no relógio do servidor (que roda em UTC: das 21h
// às 24h no horário de Brasília o servidor já estava no dia seguinte, e
// "Neste dia", o explorador de períodos e o comparador erravam o dia).
//
// O app manda ?today=AAAA-MM-DD com a data local da cidade (vem do
// próprio /api/weather, que usa o fuso da coordenada). Sem esse campo,
// ou se ele vier estranho (mais de 1 dia longe da data UTC), usa a data
// de Brasília.

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

export function dateInTimeZone(now: Date, timeZone = "America/Sao_Paulo"): string {
  // en-CA formata como AAAA-MM-DD
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function cityToday(params: URLSearchParams, now = new Date()): string {
  const t = params.get("today") || "";
  if (DATE_RE.test(t) && !Number.isNaN(Date.parse(t + "T00:00:00Z"))) {
    const utcDay = Date.parse(now.toISOString().slice(0, 10) + "T00:00:00Z");
    if (Math.abs(Date.parse(t + "T00:00:00Z") - utcDay) <= DAY_MS) return t;
  }
  return dateInTimeZone(now);
}

// Mesma data N anos antes/depois; 29/02 vira 28/02 em ano comum.
export function shiftYear(date: string, years: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const ny = y + years;
  const lastDay = new Date(Date.UTC(ny, m, 0)).getUTCDate();
  return `${ny}-${String(m).padStart(2, "0")}-${String(Math.min(d, lastDay)).padStart(2, "0")}`;
}

export function addDaysStr(date: string, days: number): string {
  return new Date(Date.parse(date + "T00:00:00Z") + days * DAY_MS).toISOString().slice(0, 10);
}
