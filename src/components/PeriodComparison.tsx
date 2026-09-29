import { useState } from "react";
import { Loader2, Search, Droplets } from "lucide-react";
import { SimpleBarChart } from "./SimpleBarChart";

// Compara duas janelas de datas escolhidas livremente pelo usuário (ex:
// jan–jun de 2025 x jan–jun de 2026), com o volume de chuva REAL mês a
// mês nos dois períodos. Reutiliza o endpoint /api/date-range-weather
// (já existente, já 100% dado real: ERA5 histórico + previsão real até
// 16 dias + "indisponível" explícito além disso) chamado uma vez para
// cada período — nenhum dado é inventado ou estimado aqui.

interface DayPoint {
  date: string; // YYYY-MM-DD
  tempMax: number | null;
  tempMin: number | null;
  precipitationSum: number | null;
  weatherCode: number | null;
  source: "historical" | "forecast" | "unavailable";
}

interface MonthBucket {
  yearMonth: string; // YYYY-MM
  precipitationSum: number | null;
  unavailable: boolean; // todos os dias do mês sem dado
  partial: boolean; // alguns dias do mês sem dado
  days: DayPoint[]; // dias reais desse mês, pro detalhe ao clicar
}

interface RangeInput {
  start: string;
  end: string;
}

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

function bucketByMonth(days: DayPoint[]): MonthBucket[] {
  const byMonth = new Map<string, DayPoint[]>();
  for (const d of days) {
    const ym = d.date.slice(0, 7);
    if (!byMonth.has(ym)) byMonth.set(ym, []);
    byMonth.get(ym)!.push(d);
  }
  return Array.from(byMonth.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([yearMonth, monthDays]) => {
      const known = monthDays.filter((d) => d.source !== "unavailable");
      const sum = known.reduce((acc, d) => acc + (d.precipitationSum ?? 0), 0);
      return {
        yearMonth,
        precipitationSum: known.length > 0 ? Math.round(sum * 10) / 10 : null,
        unavailable: known.length === 0,
        partial: known.length > 0 && known.length < monthDays.length,
        days: monthDays,
      };
    });
}

function defaultRanges(): { a: RangeInput; b: RangeInput } {
  const y = new Date().getFullYear();
  return {
    a: { start: `${y - 1}-01-01`, end: `${y - 1}-06-30` },
    b: { start: `${y}-01-01`, end: `${y}-06-30` },
  };
}

async function fetchDays(lat: number, lon: number, range: RangeInput): Promise<DayPoint[]> {
  const res = await fetch(
    `/api/date-range-weather?lat=${lat}&lon=${lon}&start=${range.start}&end=${range.end}`,
  );
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || "Não foi possível buscar esse período.");
  return body.current as DayPoint[];
}

function MonthChart({
  title,
  buckets,
  max,
  color,
  selected,
  onSelect,
}: {
  title: string;
  buckets: MonthBucket[];
  max: number;
  color: "primary" | "secondary";
  selected: number | null;
  onSelect: (i: number | null) => void;
}) {
  const chartData = buckets.map((b) => ({
    label: fmtMonthShort(b.yearMonth),
    value: b.precipitationSum,
    unavailable: b.unavailable,
    isSecondary: color === "secondary",
  }));

  const selectedBucket = selected != null ? buckets[selected] : null;
  const rainyDays = selectedBucket
    ? selectedBucket.days.filter((d) => d.source !== "unavailable" && (d.precipitationSum ?? 0) > 0)
    : [];

  return (
    <div>
      <p className="text-[10px] text-white/55 mb-1.5">
        Chuva por mês (mm) — <span className={color === "primary" ? "text-sky-300" : "text-white/70"}>{title}</span>
      </p>
      {buckets.length === 0 ? (
        <p className="text-[11px] text-white/45">Sem dado para este período.</p>
      ) : (
        <SimpleBarChart
          data={chartData}
          unit="mm"
          maxOverride={max}
          selectedIndex={selected}
          onBarClick={(i) => onSelect(selected === i ? null : i)}
        />
      )}

      {selectedBucket && (
        <div className="mt-2 bg-black/25 rounded-xl p-3 animate-fade-in">
          <p className="text-[10px] font-semibold text-white/70 mb-1.5">
            {fmtMonthFull(selectedBucket.yearMonth)} — dias com chuva
          </p>
          {selectedBucket.partial && (
            <p className="text-[9.5px] text-amber-300/80 mb-1.5">
              Alguns dias deste mês ainda não têm dado disponível.
            </p>
          )}
          {rainyDays.length === 0 ? (
            <p className="text-[10.5px] text-white/50">Sem chuva registrada nos dias com dado disponível.</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {rainyDays.map((d) => (
                <li key={d.date} className="flex items-center justify-between text-[10.5px] text-white/75">
                  <span className="flex items-center gap-1">
                    <Droplets className="w-3 h-3 text-sky-300" />
                    {fmtDayLabel(d.date)}
                  </span>
                  <span className="font-semibold">{d.precipitationSum!.toFixed(1)}mm</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export function PeriodComparison({ lat, lon, isAdmin }: { lat: number; lon: number; isAdmin?: boolean }) {
  const initial = defaultRanges();
  const [rangeA, setRangeA] = useState<RangeInput>(initial.a);
  const [rangeB, setRangeB] = useState<RangeInput>(initial.b);
  const [bucketsA, setBucketsA] = useState<MonthBucket[] | null>(null);
  const [bucketsB, setBucketsB] = useState<MonthBucket[] | null>(null);
  const [selectedA, setSelectedA] = useState<number | null>(null);
  const [selectedB, setSelectedB] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCompare() {
    setLoading(true);
    setError(null);
    setBucketsA(null);
    setBucketsB(null);
    setSelectedA(null);
    setSelectedB(null);
    try {
      if (new Date(rangeA.end) < new Date(rangeA.start) || new Date(rangeB.end) < new Date(rangeB.start)) {
        setError("A data final precisa ser depois da data inicial, nos dois períodos.");
        return;
      }
      const [daysA, daysB] = await Promise.all([
        fetchDays(lat, lon, rangeA),
        fetchDays(lat, lon, rangeB),
      ]);
      setBucketsA(bucketByMonth(daysA));
      setBucketsB(bucketByMonth(daysB));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha de conexão.");
    } finally {
      setLoading(false);
    }
  }

  const combinedMax =
    bucketsA && bucketsB
      ? Math.max(
          1,
          ...[...bucketsA, ...bucketsB].map((b) => b.precipitationSum ?? 0),
        )
      : 1;

  return (
    <div className="mt-3 pt-3 border-t border-white/10 flex flex-col gap-3 animate-fade-in">
      <div className="grid grid-cols-2 gap-2">
        <div className="flex flex-col gap-1">
          <span className="text-[10px] text-white/50">Período A</span>
          <div className="flex items-center gap-1">
            <input
              type="date"
              value={rangeA.start}
              onChange={(e) => setRangeA((r) => ({ ...r, start: e.target.value }))}
              className="flex-1 bg-black/25 rounded-lg px-1.5 py-1.5 text-[11px] outline-none min-w-0"
            />
            <input
              type="date"
              value={rangeA.end}
              onChange={(e) => setRangeA((r) => ({ ...r, end: e.target.value }))}
              className="flex-1 bg-black/25 rounded-lg px-1.5 py-1.5 text-[11px] outline-none min-w-0"
            />
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-[10px] text-white/50">Período B</span>
          <div className="flex items-center gap-1">
            <input
              type="date"
              value={rangeB.start}
              onChange={(e) => setRangeB((r) => ({ ...r, start: e.target.value }))}
              className="flex-1 bg-black/25 rounded-lg px-1.5 py-1.5 text-[11px] outline-none min-w-0"
            />
            <input
              type="date"
              value={rangeB.end}
              onChange={(e) => setRangeB((r) => ({ ...r, end: e.target.value }))}
              className="flex-1 bg-black/25 rounded-lg px-1.5 py-1.5 text-[11px] outline-none min-w-0"
            />
          </div>
        </div>
      </div>

      <button
        onClick={handleCompare}
        disabled={loading}
        className="bg-white text-slate-900 text-xs font-semibold rounded-xl py-2.5 flex items-center justify-center gap-2 disabled:opacity-60"
      >
        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
        Comparar
      </button>

      {error && <p className="text-xs text-red-300">{error}</p>}

      {bucketsA && bucketsB && (
        <div className="flex flex-col gap-4">
          <MonthChart
            title={`${rangeA.start.slice(0, 7)} a ${rangeA.end.slice(0, 7)}`}
            buckets={bucketsA}
            max={combinedMax}
            color="primary"
            selected={selectedA}
            onSelect={setSelectedA}
          />
          <MonthChart
            title={`${rangeB.start.slice(0, 7)} a ${rangeB.end.slice(0, 7)}`}
            buckets={bucketsB}
            max={combinedMax}
            color="secondary"
            selected={selectedB}
            onSelect={setSelectedB}
          />
          {[...bucketsA, ...bucketsB].some((b) => b.unavailable) && (
            <p className="text-[10px] text-amber-300/80">
              Meses além de ~16 dias no futuro não têm previsão real disponível — barras cinzas
              indicam ausência de dado, nunca zero.
            </p>
          )}
        </div>
      )}

      <p className="text-[10px] text-white/40">
        Toque numa barra para ver os dias de chuva daquele mês. Dado real{isAdmin && " · Open-Meteo (ERA5)"}
      </p>
    </div>
  );
}
