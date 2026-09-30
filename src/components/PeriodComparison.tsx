import { useState } from "react";
import { Loader2, Search, Droplets, Sun, Wind } from "lucide-react";
import { SimpleBarChart } from "./SimpleBarChart";
import { getUvLevel } from "./UvIndexCard";
import { getAqiLevel } from "./AirQualityCard";
import { apiFetch } from "../lib/api";
import { cityToday } from "../lib/cityDate";

// Compara duas janelas de datas escolhidas livremente pelo usuário (ex:
// jan–jun de 2025 x jan–jun de 2026), mês a mês, para três medidas:
//
// - "rain": volume de chuva REAL (soma do mês) — /api/date-range-weather
//   (ERA5 histórico + previsão real até 16 dias).
// - "uv": índice UV máximo de cada dia (média do mês) — /api/metric-range
//   (arquivo de previsões dos modelos, Open-Meteo).
// - "aqi": qualidade do ar, US AQI médio de cada dia (média do mês) —
//   /api/metric-range (modelo CAMS/Copernicus, Open-Meteo).
//
// Cada período é buscado uma vez; tocar numa barra mostra os dias
// daquele mês com o valor de cada um. Nenhum dado é inventado: dia sem
// valor fica "sem dado" (barra cinza), nunca zero.

export type ComparisonMetric = "rain" | "uv" | "aqi";

interface NormDay {
  date: string; // YYYY-MM-DD
  value: number | null;
  peak: number | null;
  source: "historical" | "forecast" | "unavailable";
}

interface MonthBucket {
  yearMonth: string; // YYYY-MM
  value: number | null;
  unavailable: boolean; // todos os dias do mês sem dado
  partial: boolean; // alguns dias do mês sem dado
  days: NormDay[]; // dias reais desse mês, pro detalhe ao clicar
}

interface RangeInput {
  start: string;
  end: string;
}

interface MetricDef {
  chartTitle: string;
  aggregate: "sum" | "mean";
  decimals: number;
  unit: string;
  detailTitle: string;
  summaryLabel: string;
  emptyDetail: string;
  sourceNote: string;
  Icon: typeof Droplets;
  fetchDays: (lat: number, lon: number, range: RangeInput) => Promise<NormDay[]>;
  showDay: (d: NormDay) => boolean;
  dayText: (d: NormDay) => string;
  dayTone: (d: NormDay) => string;
}

async function getJson(url: string): Promise<any> {
  const res = await apiFetch(url);
  let body: any = null;
  try {
    body = await res.json();
  } catch {
    /* sem JSON */
  }
  if (!res.ok) throw new Error(body?.error || "Não foi possível buscar esse período.");
  return body;
}

const METRICS: Record<ComparisonMetric, MetricDef> = {
  rain: {
    chartTitle: "Chuva por mês (mm)",
    aggregate: "sum",
    decimals: 1,
    unit: "mm",
    detailTitle: "dias com chuva",
    summaryLabel: "Chuva total",
    emptyDetail: "Sem chuva registrada nos dias com dado disponível.",
    sourceNote: "Chuva real (ERA5 e previsão até 16 dias)",
    Icon: Droplets,
    fetchDays: async (lat, lon, r) => {
      const body = await getJson(
        `/api/date-range-weather?lat=${lat}&lon=${lon}&start=${r.start}&end=${r.end}&today=${cityToday()}`,
      );
      return (body.current as { date: string; precipitationSum: number | null; source: NormDay["source"] }[]).map(
        (d) => ({ date: d.date, value: d.precipitationSum, peak: d.precipitationSum, source: d.source }),
      );
    },
    showDay: (d) => (d.value ?? 0) > 0,
    dayText: (d) => `${d.value!.toFixed(1)}mm`,
    dayTone: () => "text-white/80",
  },
  uv: {
    chartTitle: "UV máximo médio por mês",
    aggregate: "mean",
    decimals: 1,
    unit: "",
    detailTitle: "UV máximo de cada dia",
    summaryLabel: "UV máximo médio",
    emptyDetail: "Sem dado de UV neste mês.",
    sourceNote: "UV máximo do dia pelos modelos meteorológicos (Open-Meteo), com dado a partir de 2021",
    Icon: Sun,
    fetchDays: async (lat, lon, r) =>
      (await getJson(`/api/metric-range?metric=uv&lat=${lat}&lon=${lon}&start=${r.start}&end=${r.end}&today=${cityToday()}`))
        .days,
    showDay: (d) => d.value != null,
    dayText: (d) => d.value!.toFixed(1),
    dayTone: (d) => getUvLevel(d.value!).color,
  },
  aqi: {
    chartTitle: "Qualidade do ar média por mês (US AQI)",
    aggregate: "mean",
    decimals: 0,
    unit: "",
    detailTitle: "qualidade do ar de cada dia (média · pico)",
    summaryLabel: "Qualidade do ar média",
    emptyDetail: "Sem dado de qualidade do ar neste mês.",
    sourceNote: "US AQI do modelo CAMS/Copernicus (Open-Meteo), com dado a partir de 05/08/2022",
    Icon: Wind,
    fetchDays: async (lat, lon, r) =>
      (await getJson(`/api/metric-range?metric=aqi&lat=${lat}&lon=${lon}&start=${r.start}&end=${r.end}&today=${cityToday()}`))
        .days,
    showDay: (d) => d.value != null,
    dayText: (d) => `${Math.round(d.value!)} · ${Math.round(d.peak ?? d.value!)}`,
    dayTone: (d) => getAqiLevel(d.value!).color,
  },
};

const MONTH_ABBREV = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

function fmtMonthShort(ym: string): string {
  const [, m] = ym.split("-");
  return MONTH_ABBREV[Number(m) - 1];
}

function fmtMonthFull(ym: string): string {
  const [y, m] = ym.split("-");
  return `${MONTH_ABBREV[Number(m) - 1]}/${y.slice(2)}`;
}

function fmtDayLabel(iso: string): string {
  const d = new Date(iso + "T12:00:00");
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

function known(days: NormDay[]): NormDay[] {
  return days.filter((d) => d.source !== "unavailable" && d.value != null);
}

function aggregate(days: NormDay[], how: "sum" | "mean"): number | null {
  const k = known(days);
  if (!k.length) return null;
  const sum = k.reduce((acc, d) => acc + (d.value ?? 0), 0);
  return Math.round((how === "sum" ? sum : sum / k.length) * 10) / 10;
}

function bucketByMonth(days: NormDay[], how: "sum" | "mean"): MonthBucket[] {
  const byMonth = new Map<string, NormDay[]>();
  for (const d of days) {
    const ym = d.date.slice(0, 7);
    if (!byMonth.has(ym)) byMonth.set(ym, []);
    byMonth.get(ym)!.push(d);
  }
  return Array.from(byMonth.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([yearMonth, monthDays]) => {
      const k = known(monthDays);
      return {
        yearMonth,
        value: aggregate(monthDays, how),
        unavailable: k.length === 0,
        partial: k.length > 0 && k.length < monthDays.length,
        days: monthDays,
      };
    });
}

function defaultRanges(): { a: RangeInput; b: RangeInput } {
  const y = Number(cityToday().slice(0, 4));
  return {
    a: { start: `${y - 1}-01-01`, end: `${y - 1}-06-30` },
    b: { start: `${y}-01-01`, end: `${y}-06-30` },
  };
}

function rangeTitle(r: RangeInput): string {
  const a = fmtMonthFull(r.start.slice(0, 7));
  const b = fmtMonthFull(r.end.slice(0, 7));
  return a === b ? a : `${a} a ${b}`;
}

function MonthChart({
  def,
  title,
  buckets,
  max,
  color,
  selected,
  onSelect,
}: {
  def: MetricDef;
  title: string;
  buckets: MonthBucket[];
  max: number;
  color: "primary" | "secondary";
  selected: number | null;
  onSelect: (i: number | null) => void;
}) {
  const chartData = buckets.map((b) => ({
    label: fmtMonthShort(b.yearMonth),
    value: b.value,
    unavailable: b.unavailable,
    isSecondary: color === "secondary",
  }));

  const selectedBucket = selected != null ? buckets[selected] : null;
  const shownDays = selectedBucket
    ? selectedBucket.days.filter((d) => d.source !== "unavailable" && d.value != null && def.showDay(d))
    : [];
  const compactGrid = def.aggregate === "mean";

  return (
    <div>
      <p className="text-xs text-white/65 mb-1.5">
        {def.chartTitle} — <span className={color === "primary" ? "text-sky-300" : "text-white/70"}>{title}</span>
      </p>
      {buckets.length === 0 ? (
        <p className="text-xs text-white/65">Sem dado para este período.</p>
      ) : (
        <SimpleBarChart
          data={chartData}
          unit={def.unit}
          decimals={def.decimals}
          maxOverride={max}
          selectedIndex={selected}
          onBarClick={(i) => onSelect(selected === i ? null : i)}
        />
      )}

      {selectedBucket && (
        <div className="mt-2 bg-black/25 rounded-xl p-3 animate-fade-in">
          <p className="text-xs font-semibold text-white/70 mb-1.5">
            {fmtMonthFull(selectedBucket.yearMonth)} — {def.detailTitle}
          </p>
          {selectedBucket.partial && (
            <p className="text-xs text-amber-300 mb-1.5">Alguns dias deste mês não têm dado disponível.</p>
          )}
          {shownDays.length === 0 ? (
            <p className="text-xs text-white/65">{def.emptyDetail}</p>
          ) : compactGrid ? (
            <ul className={`grid gap-x-3 gap-y-1 ${def.decimals === 0 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3 sm:grid-cols-5"}`}>
              {shownDays.map((d) => (
                <li key={d.date} className="flex items-center justify-between gap-1 text-xs">
                  <span className="text-white/65 tabular-nums">{fmtDayLabel(d.date)}</span>
                  <span className={`font-semibold tabular-nums ${def.dayTone(d)}`}>{def.dayText(d)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="flex flex-col gap-1">
              {shownDays.map((d) => (
                <li key={d.date} className="flex items-center justify-between text-xs text-white/75">
                  <span className="flex items-center gap-1">
                    <def.Icon className="w-3 h-3 text-sky-300" />
                    {fmtDayLabel(d.date)}
                  </span>
                  <span className={`font-semibold ${def.dayTone(d)}`}>{def.dayText(d)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export function PeriodComparison({
  lat,
  lon,
  isAdmin,
  metric = "rain",
  plain = false,
}: {
  lat: number;
  lon: number;
  isAdmin?: boolean;
  metric?: ComparisonMetric;
  /** Sem a linha e o espaço de cima (quando já está dentro de um card com abas). */
  plain?: boolean;
}) {
  const def = METRICS[metric];
  const initial = defaultRanges();
  const [rangeA, setRangeA] = useState<RangeInput>(initial.a);
  const [rangeB, setRangeB] = useState<RangeInput>(initial.b);
  const [daysA, setDaysA] = useState<NormDay[] | null>(null);
  const [daysB, setDaysB] = useState<NormDay[] | null>(null);
  const [shownA, setShownA] = useState<RangeInput>(initial.a);
  const [shownB, setShownB] = useState<RangeInput>(initial.b);
  const [selectedA, setSelectedA] = useState<number | null>(null);
  const [selectedB, setSelectedB] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCompare() {
    setError(null);
    if (!rangeA.start || !rangeA.end || !rangeB.start || !rangeB.end) {
      setError("Preencha as datas dos dois períodos.");
      return;
    }
    if (rangeA.end < rangeA.start || rangeB.end < rangeB.start) {
      setError("A data final precisa ser depois da data inicial, nos dois períodos.");
      return;
    }
    setLoading(true);
    setDaysA(null);
    setDaysB(null);
    setSelectedA(null);
    setSelectedB(null);
    try {
      const [a, b] = await Promise.all([def.fetchDays(lat, lon, rangeA), def.fetchDays(lat, lon, rangeB)]);
      setDaysA(a);
      setDaysB(b);
      setShownA(rangeA);
      setShownB(rangeB);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha de conexão.");
    } finally {
      setLoading(false);
    }
  }

  const bucketsA = daysA ? bucketByMonth(daysA, def.aggregate) : null;
  const bucketsB = daysB ? bucketByMonth(daysB, def.aggregate) : null;
  const combinedMax =
    bucketsA && bucketsB ? Math.max(1, ...[...bucketsA, ...bucketsB].map((b) => b.value ?? 0)) : 1;
  const totalA = daysA ? aggregate(daysA, def.aggregate) : null;
  const totalB = daysB ? aggregate(daysB, def.aggregate) : null;
  const fmtTotal = (v: number | null) =>
    v == null ? "sem dado" : `${v.toFixed(def.decimals)}${def.unit ? ` ${def.unit}` : ""}`;

  const dateCls = "flex-1 bg-black/25 rounded-lg px-1.5 py-1.5 text-xs outline-none min-w-0";

  return (
    <div className={`${plain ? "" : "mt-3 pt-3 border-t border-white/10 "}flex flex-col gap-3 animate-fade-in text-left`}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {(
          [
            ["Período A", rangeA, setRangeA],
            ["Período B", rangeB, setRangeB],
          ] as const
        ).map(([label, range, setRange]) => (
          <div key={label} className="flex flex-col gap-1">
            <span className="text-xs text-white/65">{label}</span>
            <div className="flex items-center gap-1">
              <input
                type="date"
                value={range.start}
                onChange={(e) => setRange((r) => ({ ...r, start: e.target.value }))}
                className={dateCls}
                aria-label={`${label}: data inicial`}
              />
              <span className="text-white/65 text-xs">até</span>
              <input
                type="date"
                value={range.end}
                onChange={(e) => setRange((r) => ({ ...r, end: e.target.value }))}
                className={dateCls}
                aria-label={`${label}: data final`}
              />
            </div>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={handleCompare}
        disabled={loading}
        className="bg-white text-slate-900 text-xs font-semibold rounded-xl py-2.5 flex items-center justify-center gap-2 disabled:opacity-60"
      >
        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
        Comparar
      </button>

      {error && (
        <p role="alert" className="text-xs text-red-300">
          {error}
        </p>
      )}

      {bucketsA && bucketsB && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                [shownA, totalA, "text-sky-300"],
                [shownB, totalB, "text-white/80"],
              ] as const
            ).map(([r, total, cls], i) => (
              <div key={i} className="bg-black/20 rounded-xl px-3 py-2">
                <p className="text-xs text-white/65">
                  {def.summaryLabel} · {rangeTitle(r)}
                </p>
                <p className={`text-base font-semibold tabular-nums ${cls}`}>{fmtTotal(total)}</p>
              </div>
            ))}
          </div>
          <MonthChart
            def={def}
            title={rangeTitle(shownA)}
            buckets={bucketsA}
            max={combinedMax}
            color="primary"
            selected={selectedA}
            onSelect={setSelectedA}
          />
          <MonthChart
            def={def}
            title={rangeTitle(shownB)}
            buckets={bucketsB}
            max={combinedMax}
            color="secondary"
            selected={selectedB}
            onSelect={setSelectedB}
          />
          {[...bucketsA, ...bucketsB].some((b) => b.unavailable) && (
            <p className="text-xs text-amber-300">
              Barras cinzas são meses sem dado disponível (fora do período coberto pela fonte ou além da
              previsão) — nunca zero.
            </p>
          )}
        </div>
      )}

      <p className="text-xs text-white/65">
        Toque numa barra para ver os dias daquele mês. {def.sourceNote} · Open-Meteo.
      </p>
    </div>
  );
}
