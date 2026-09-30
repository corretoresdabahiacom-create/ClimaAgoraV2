import { useId, useState } from "react";
import { CalendarRange, ChevronDown, Loader2, Search } from "lucide-react";
import { SimpleBarChart } from "./SimpleBarChart";
import { PeriodComparison } from "./PeriodComparison";
import { apiFetch } from "../lib/api";
import { cityToday } from "../lib/cityDate";

interface DayPoint {
  date: string;
  tempMax: number | null;
  tempMin: number | null;
  precipitationSum: number | null;
  weatherCode: number | null;
  source: "historical" | "forecast" | "unavailable";
}

interface MonthPoint {
  yearMonth: string;
  precipitationSum: number | null;
  tempAvgMax: number | null;
  tempAvgMin: number | null;
  source: "historical" | "forecast" | "partial" | "unavailable";
}

function fmtDayLabel(iso: string): string {
  const d = new Date(iso + "T12:00:00");
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

const MONTH_ABBREV = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

function fmtMonthLabel(ym: string): string {
  const [y, m] = ym.split("-");
  return `${MONTH_ABBREV[Number(m) - 1]}/${y.slice(2)}`;
}

type Mode = "days" | "two" | "years";

const MODES: { id: Mode; label: string; hint: string }[] = [
  { id: "days", label: "Ano passado", hint: "Chuva dia a dia nas datas escolhidas e no mesmo período do ano passado." },
  { id: "two", label: "Dois períodos", hint: "Dois intervalos quaisquer, lado a lado, mês a mês." },
  { id: "years", label: "Vários anos", hint: "Chuva de cada mês ao longo dos anos escolhidos." },
];

// Um lugar só para comparar datas (antes eram dois: "Pesquisar Período
// Personalizado" aqui e "Comparar outras datas" dentro de "Neste dia",
// com funções parecidas). O botão de "Neste dia" agora abre este card.
export function CustomPeriodExplorer({
  lat,
  lon,
  isAdmin,
  expanded,
  onToggle,
}: {
  lat: number;
  lon: number;
  isAdmin?: boolean;
  expanded: boolean;
  onToggle: () => void;
}) {
  const [mode, setMode] = useState<Mode>("days");
  const panelId = useId();

  // Modo dias
  // Data de hoje NA CIDADE (antes era a data UTC, que vira o dia às 21h).
  const todayStr = cityToday();
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [dayResult, setDayResult] = useState<{ current: DayPoint[]; lastYear: DayPoint[] } | null>(null);

  // Modo anos
  const currentYear = Number(todayStr.slice(0, 4));
  const [startYear, setStartYear] = useState(String(currentYear - 1));
  const [endYear, setEndYear] = useState(String(currentYear));
  const [yearResult, setYearResult] = useState<{ months: MonthPoint[] } | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function searchDays() {
    setLoading(true);
    setError(null);
    setDayResult(null);
    try {
      const res = await apiFetch(
        `/api/date-range-weather?lat=${lat}&lon=${lon}&start=${startDate}&end=${endDate}&today=${cityToday()}`,
      );
      const body = await res.json();
      if (!res.ok) {
        setError(body.error || "Não foi possível buscar esse período.");
      } else {
        setDayResult(body);
      }
    } catch {
      setError("Falha de conexão.");
    } finally {
      setLoading(false);
    }
  }

  async function searchYears() {
    setLoading(true);
    setError(null);
    setYearResult(null);
    try {
      const res = await apiFetch(
        `/api/year-range-weather?lat=${lat}&lon=${lon}&startYear=${startYear}&endYear=${endYear}&today=${cityToday()}`,
      );
      const body = await res.json();
      if (!res.ok) {
        setError(body.error || "Não foi possível buscar esse período.");
      } else {
        setYearResult(body);
      }
    } catch {
      setError("Falha de conexão.");
    } finally {
      setLoading(false);
    }
  }

  const dayChartData = dayResult
    ? dayResult.current.map((d) => ({
        label: fmtDayLabel(d.date),
        value: d.precipitationSum,
        unavailable: d.source === "unavailable",
      }))
    : [];
  const dayChartLastYear = dayResult
    ? dayResult.lastYear.map((d) => ({
        label: fmtDayLabel(d.date),
        value: d.precipitationSum,
        isSecondary: true,
      }))
    : [];

  const monthChartData = yearResult
    ? yearResult.months.map((m) => ({
        label: fmtMonthLabel(m.yearMonth),
        value: m.precipitationSum,
        unavailable: m.source === "unavailable",
      }))
    : [];

  return (
    <div className="px-5 mt-5" id="comparar-periodos">
      <div className="glass rounded-3xl p-4">
        <h2 className="m-0">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={expanded}
            aria-controls={panelId}
            className="w-full min-h-8 flex items-center gap-2 -my-1 rounded-lg text-left"
          >
            <CalendarRange className="w-4 h-4 text-white/65 shrink-0" aria-hidden="true" />
            <span className="text-xs font-semibold text-white/65 uppercase tracking-wide flex-1">
              Comparar períodos
            </span>
            <ChevronDown
              className={`w-4 h-4 text-white/65 shrink-0 transition-transform ${expanded ? "rotate-180" : ""}`}
              aria-hidden="true"
            />
          </button>
        </h2>

        {!expanded && (
          <p className="text-xs text-white/65 mt-1">
            Chuva nas datas que você escolher: contra o ano passado, entre dois períodos ou mês a mês
            em vários anos.
          </p>
        )}

        {expanded && (
          <div id={panelId} className="mt-3 flex flex-col gap-4 animate-fade-in">
            <div className="flex gap-1 p-1 bg-black/25 rounded-full" role="group" aria-label="Tipo de comparação">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setMode(m.id);
                    setError(null);
                  }}
                  aria-pressed={mode === m.id}
                  className={`flex-1 min-h-8 px-1 rounded-full text-xs font-semibold ${
                    mode === m.id ? "bg-white/15 text-white" : "text-white/70"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-white/65 -mt-2">{MODES.find((m) => m.id === mode)!.hint}</p>

            {mode === "two" ? (
              <PeriodComparison lat={lat} lon={lon} isAdmin={isAdmin} plain />
            ) : mode === "days" ? (
              <>
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    aria-label="Data inicial"
                    className="flex-1 bg-black/25 rounded-lg px-2 py-2 text-xs outline-none"
                  />
                  <span className="text-white/65 text-xs">até</span>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    aria-label="Data final"
                    className="flex-1 bg-black/25 rounded-lg px-2 py-2 text-xs outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={searchDays}
                  disabled={loading}
                  className="bg-white text-slate-900 text-xs font-semibold rounded-xl py-2.5 flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                  Buscar
                </button>

                {error && (
                  <p role="alert" className="text-xs text-red-300">
                    {error}
                  </p>
                )}

                {dayResult && (
                  <div className="flex flex-col gap-3">
                    <div>
                      <p className="text-xs text-white/65 mb-1.5">
                        Chuva por dia (mm) — <span className="text-sky-300">período atual</span>
                      </p>
                      <SimpleBarChart data={dayChartData} unit="mm" />
                    </div>
                    <div>
                      <p className="text-xs text-white/65 mb-1.5">
                        Mesmo período, <span className="text-white/70">ano passado</span>
                      </p>
                      <SimpleBarChart data={dayChartLastYear} unit="mm" />
                    </div>
                    {dayResult.current.some((d) => d.source === "unavailable") && (
                      <p className="text-xs text-amber-300">
                        Dias além de 16 dias no futuro não têm previsão real disponível — barras
                        cinzas indicam ausência de dado, não zero.
                      </p>
                    )}
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    value={startYear}
                    onChange={(e) => setStartYear(e.target.value)}
                    placeholder="Ano inicial"
                    aria-label="Ano inicial"
                    className="flex-1 bg-black/25 rounded-lg px-2 py-2 text-xs outline-none"
                  />
                  <span className="text-white/65 text-xs">até</span>
                  <input
                    type="number"
                    value={endYear}
                    onChange={(e) => setEndYear(e.target.value)}
                    placeholder="Ano final"
                    aria-label="Ano final"
                    className="flex-1 bg-black/25 rounded-lg px-2 py-2 text-xs outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={searchYears}
                  disabled={loading}
                  className="bg-white text-slate-900 text-xs font-semibold rounded-xl py-2.5 flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                  Buscar
                </button>

                {error && (
                  <p role="alert" className="text-xs text-red-300">
                    {error}
                  </p>
                )}

                {yearResult && (
                  <div className="flex flex-col gap-2">
                    <p className="text-xs text-white/65">Chuva por mês (mm)</p>
                    <SimpleBarChart data={monthChartData} unit="mm" />
                    {yearResult.months.some((m) => m.source === "unavailable") && (
                      <p className="text-xs text-amber-300">
                        Meses futuros além de ~16 dias não têm previsão real disponível — barras
                        cinzas indicam ausência de dado, não zero.
                      </p>
                    )}
                  </div>
                )}
              </>
            )}

            {mode !== "two" && (
              <p className="text-xs text-white/65">Dado histórico (ERA5/Copernicus) e previsão · Open-Meteo</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
