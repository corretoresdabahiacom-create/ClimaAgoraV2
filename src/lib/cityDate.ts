// "Hoje" na cidade que está na tela. O /api/weather devolve a previsão no
// fuso da própria coordenada, então daily[0].date É a data local de lá;
// o useWeather guarda aqui a cada carregamento. Os cards de histórico
// ("Neste dia", explorador de períodos, comparador) usam esta data e a
// mandam ao servidor (?today=), que antes usava o relógio UTC e errava o
// dia entre 21h e meia-noite.

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
let current: string | null = null;

export function setCityToday(date: string | null | undefined): void {
  if (date && DATE_RE.test(date)) current = date;
}

// Data do aparelho (fuso local), sem passar por UTC.
export function localDateStr(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function cityToday(): string {
  return current ?? localDateStr();
}
