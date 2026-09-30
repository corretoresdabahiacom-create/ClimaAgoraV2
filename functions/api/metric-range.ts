// GET /api/metric-range?metric=uv|aqi&lat=X&lon=Y&start=YYYY-MM-DD&end=YYYY-MM-DD
//
// Valores DIÁRIOS reais de índice UV ou de qualidade do ar num intervalo
// de datas, para a função "Comparar outras datas" dos cards de UV e de
// Qualidade do Ar. Mesmo formato de resposta do /api/date-range-weather
// (dia a dia, com "unavailable" explícito), para o app agregar por mês.
//
// Fontes e limites — conferidos na API real em 29/09/2026:
//
// UV (uv_index_max, máximo do dia):
//   Open-Meteo Historical Forecast API — arquivo das previsões dos
//   modelos meteorológicos. O ERA5 (usado na chuva) NÃO tem UV. A API
//   aceita datas de 2016-01-01 até hoje+15, mas só devolve valor a partir
//   de ~2021; antes disso vem vazio (null) e aqui vira "sem dado".
//
// Qualidade do ar (us_aqi, índice americano — o mesmo do card):
//   Open-Meteo Air Quality API (modelo CAMS/Copernicus), só por hora.
//   Aqui viram média e pico do dia (no fuso da cidade). Tem valor a
//   partir de 05/08/2022; a API recusa datas depois de hoje+6.
//
// Nunca inventa: dia sem valor vem com value=null e source="unavailable"
// — o app mostra barra cinza "sem dado", nunca zero.

import { cityToday } from "../_shared/localDate";

interface Env {}

type Metric = "uv" | "aqi";

interface DayValue {
  date: string;
  value: number | null; // UV: máximo do dia; AQI: média do dia
  peak: number | null; // AQI: pico do dia (UV: igual ao value)
  source: "historical" | "forecast" | "unavailable";
}

const MAX_RANGE_DAYS = 366;
const DAY_MS = 86_400_000;

const LIMITS: Record<Metric, { minDate: string; maxAheadDays: number }> = {
  uv: { minDate: "2016-01-01", maxAheadDays: 15 },
  aqi: { minDate: "2013-01-01", maxAheadDays: 5 },
};

function toDateStr(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function eachDay(start: string, end: string): string[] {
  const out: string[] = [];
  for (let t = Date.parse(start + "T00:00:00Z"); t <= Date.parse(end + "T00:00:00Z"); t += DAY_MS) {
    out.push(toDateStr(new Date(t)));
  }
  return out;
}

function json(body: unknown, status = 200, maxAge = 0): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": maxAge > 0 ? `public, max-age=${maxAge}` : "no-store",
    },
  });
}

async function fetchUv(lat: number, lon: number, start: string, end: string): Promise<Map<string, number>> {
  const url =
    `https://historical-forecast-api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&start_date=${start}&end_date=${end}&daily=uv_index_max&timezone=auto`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Open-Meteo UV ${res.status}`);
  const data: any = await res.json();
  const out = new Map<string, number>();
  (data?.daily?.time ?? []).forEach((d: string, i: number) => {
    const v = data.daily.uv_index_max?.[i];
    if (typeof v === "number") out.set(d, Math.round(v * 10) / 10);
  });
  return out;
}

async function fetchAqi(
  lat: number,
  lon: number,
  start: string,
  end: string,
): Promise<Map<string, { mean: number; peak: number }>> {
  const url =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}` +
    `&start_date=${start}&end_date=${end}&hourly=us_aqi&timezone=auto`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Open-Meteo qualidade do ar ${res.status}`);
  const data: any = await res.json();
  const byDay = new Map<string, number[]>();
  (data?.hourly?.time ?? []).forEach((t: string, i: number) => {
    const v = data.hourly.us_aqi?.[i];
    if (typeof v !== "number") return;
    const d = t.slice(0, 10);
    if (!byDay.has(d)) byDay.set(d, []);
    byDay.get(d)!.push(v);
  });
  const out = new Map<string, { mean: number; peak: number }>();
  for (const [d, vals] of byDay) {
    // Dia com poucas horas medidas não representa o dia — fica sem dado.
    if (vals.length < 18) continue;
    out.set(d, {
      mean: Math.round(vals.reduce((a, b) => a + b, 0) / vals.length),
      peak: Math.round(Math.max(...vals)),
    });
  }
  return out;
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const url = new URL(context.request.url);
  const metric = url.searchParams.get("metric") as Metric;
  const lat = parseFloat(url.searchParams.get("lat") || "");
  const lon = parseFloat(url.searchParams.get("lon") || "");
  const start = url.searchParams.get("start") || "";
  const end = url.searchParams.get("end") || "";

  if (
    (metric !== "uv" && metric !== "aqi") ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    Math.abs(lat) > 90 ||
    Math.abs(lon) > 180 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(start) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(end) ||
    Number.isNaN(Date.parse(start)) ||
    Number.isNaN(Date.parse(end))
  ) {
    return json({ error: "Parâmetros inválidos." }, 400);
  }
  if (end < start) return json({ error: "Data final antes da data inicial." }, 400);
  const days = eachDay(start, end);
  if (days.length > MAX_RANGE_DAYS) {
    return json({ error: `Intervalo muito longo (máximo ${MAX_RANGE_DAYS} dias).` }, 400);
  }

  // Recorta o pedido ao que a API aceita; o resto do intervalo fica
  // "sem dado" em vez de dar erro para o intervalo inteiro.
  // "Hoje" na cidade (localDate.ts), não no relógio UTC do servidor.
  const today = cityToday(url.searchParams);
  const lim = LIMITS[metric];
  const maxDate = toDateStr(new Date(Date.parse(today + "T00:00:00Z") + lim.maxAheadDays * DAY_MS));
  const qStart = start < lim.minDate ? lim.minDate : start;
  const qEnd = end > maxDate ? maxDate : end;

  const values = new Map<string, { value: number; peak: number }>();
  if (qStart <= qEnd) {
    try {
      if (metric === "uv") {
        for (const [d, v] of await fetchUv(lat, lon, qStart, qEnd)) values.set(d, { value: v, peak: v });
      } else {
        for (const [d, v] of await fetchAqi(lat, lon, qStart, qEnd)) values.set(d, { value: v.mean, peak: v.peak });
      }
    } catch {
      return json({ error: "Não foi possível buscar os dados agora. Tente de novo em instantes." }, 502);
    }
  }

  const result: DayValue[] = days.map((date) => {
    const v = values.get(date);
    if (!v) return { date, value: null, peak: null, source: "unavailable" };
    return { date, value: v.value, peak: v.peak, source: date >= today ? "forecast" : "historical" };
  });

  return json(
    {
      metric,
      days: result,
      source:
        metric === "uv"
          ? "Open-Meteo Historical Forecast API (UV máximo diário previsto pelos modelos)"
          : "Open-Meteo Air Quality API (CAMS/Copernicus), US AQI por hora agregado por dia",
    },
    200,
    3600,
  );
};
