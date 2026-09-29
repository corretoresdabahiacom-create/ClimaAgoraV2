import { Search, RefreshCw, TrendingUp, TrendingDown, Minus } from "lucide-react";
import { useState } from "react";
import type { WeatherData } from "../types";
import { getWeatherCodeInfo } from "../lib/weatherCodes";

interface Props {
  weather: WeatherData;
  onSearch: (query: string) => void;
  isAdmin?: boolean;
}

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const min = Math.round(diffMs / 60000);
  if (min < 1) return "agora mesmo";
  if (min === 1) return "há 1 minuto";
  if (min < 60) return `há ${min} minutos`;
  const h = Math.round(min / 60);
  return h === 1 ? "há 1 hora" : `há ${h} horas`;
}

// Extrai só a hora (ex: "18") de um horário ISO do Open-Meteo
// ("2026-09-07T18:00"), sem passar por Date/fuso-horário — evita
// ambiguidade de timezone, mesma abordagem usada na Previsão Horária.
function hourLabel(iso: string): string {
  const hh = iso.split("T")[1]?.slice(0, 2) ?? "";
  return `${Number(hh)}h`;
}

interface SparklinePoint {
  x: number;
  y: number;
  value: number;
  index: number;
}

interface SparklineData {
  pointsStr: string;
  areaStr: string;
  minPoint: SparklinePoint;
  maxPoint: SparklinePoint;
}

// Constrói a linha de tendência real a partir das próximas horas de
// temperatura já disponíveis (mesmo dado da Previsão Horária) — nunca
// um desenho decorativo aleatório. Retorna também onde ficam o ponto
// mais alto e mais baixo (com índice, pra buscar o horário real
// correspondente), para exibir a temperatura exata ali (dado real, sem
// poluir o card com um número por hora).
function buildSparklineData(temps: number[], width: number, height: number): SparklineData | null {
  if (temps.length < 2) return null;
  const min = Math.min(...temps);
  const max = Math.max(...temps);
  const span = Math.max(max - min, 1);
  const stepX = width / (temps.length - 1);

  const points: SparklinePoint[] = temps.map((t, i) => ({
    x: i * stepX,
    y: height - ((t - min) / span) * height,
    value: t,
    index: i,
  }));

  const pointsStr = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const areaStr = `0,${height} ${pointsStr} ${width},${height}`;

  const minIdx = temps.indexOf(min);
  const maxIdx = temps.indexOf(max);

  return { pointsStr, areaStr, minPoint: points[minIdx], maxPoint: points[maxIdx] };
}

interface TrendSummary {
  label: string;
  Icon: typeof TrendingUp;
  deltaLabel: string;
}

// Frase em linguagem simples sobre o que vai acontecer, a partir dos
// mesmos dados reais do gráfico — para quem não quer/consegue ler um
// mini-gráfico, mas entende "vai esquentar 4° até as 15h".
function buildTrendSummary(nextHours: { time: string; temp: number }[]): TrendSummary | null {
  if (nextHours.length < 2) return null;
  const first = nextHours[0].temp;
  const last = nextHours[nextHours.length - 1].temp;
  const delta = Math.round(last - first);
  const endLabel = hourLabel(nextHours[nextHours.length - 1].time);

  if (delta === 0) {
    return { label: `Estável até ${endLabel}`, Icon: Minus, deltaLabel: "±0°" };
  }
  if (delta > 0) {
    return { label: `Vai esquentar até ${endLabel}`, Icon: TrendingUp, deltaLabel: `+${delta}°` };
  }
  return { label: `Vai esfriar até ${endLabel}`, Icon: TrendingDown, deltaLabel: `${delta}°` };
}

export function WeatherHero({ weather, onSearch, isAdmin }: Props) {
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const info = getWeatherCodeInfo(weather.weatherCode);
  const todaySource = weather.daily[0]?.source;
  const sourceLabel = todaySource === "inmet" ? "INMET + Open-Meteo" : "Open-Meteo";

  // 24h em vez de 12h — mostra um trecho maior da tendência real do dia.
  const CHART_W = 300;
  const CHART_H = 46;
  const nextHours = weather.hourly.slice(0, 24);
  const temps = nextHours.map((h) => h.temp);
  const sparkline = buildSparklineData(temps, CHART_W, CHART_H);
  const lastHour = nextHours[nextHours.length - 1];
  const trendSummary = buildTrendSummary(nextHours);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    onSearch(query.trim());
    setQuery("");
    setSearching(false);
  }

  return (
    <div className="px-5 pt-4">
      {searching ? (
        <form onSubmit={handleSubmit} className="animate-fade-in mb-4">
          <div className="glass rounded-2xl flex items-center gap-2 pl-4 pr-1.5 py-2">
            <Search className="w-5 h-5 text-[var(--text-secondary)] shrink-0" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar cidade (ex: Salvador, BA)"
              className="bg-transparent outline-none text-base flex-1 py-2 placeholder:text-[var(--text-faint)]"
            />
            <button
              type="submit"
              className="bg-[var(--clay)] text-white text-sm font-semibold rounded-xl px-4 py-2.5 shrink-0"
            >
              Ir
            </button>
          </div>
        </form>
      ) : (
        <button
          onClick={() => setSearching(true)}
          className="glass flex items-center gap-2 text-sm font-medium text-[var(--text-secondary)] mb-4 rounded-full px-4 py-2.5 min-h-[44px]"
        >
          <Search className="w-4 h-4 shrink-0" />
          Buscar outra cidade
        </button>
      )}

      <div className="glass rounded-[20px] p-5">
        <div className="flex items-center gap-1.5 text-[13px] text-[var(--text-secondary)] font-medium">
          <span className="w-[5px] h-[5px] rounded-full bg-[var(--sage)]" />
          {weather.city ? `${weather.city}${weather.state ? `, ${weather.state}` : ""}` : "Sua localização"}
        </div>

        <div className="flex justify-between items-start mt-2.5">
          <div className="text-[58px] font-bold leading-none tracking-tight">
            {Math.round(weather.temp)}
            <span className="text-[26px] font-medium text-[var(--text-secondary)]">°C</span>
          </div>
          <div className="text-right pt-2">
            <div className="text-sm font-semibold">{info.label}</div>
            <div className="text-[11.5px] text-[var(--text-secondary)] mt-1 leading-relaxed">
              Máx {Math.round(weather.tempMax)}° · Mín {Math.round(weather.tempMin)}°
              <br />
              Sensação {Math.round(weather.feelsLike)}°
            </div>
          </div>
        </div>

        {sparkline && (
          <div className="mt-4">
            <div className="flex justify-between text-[10px] text-[var(--text-faint)] font-medium uppercase tracking-wide mb-1">
              <span>Tendência de agora</span>
              <span>Próximas {nextHours.length}h</span>
            </div>

            {trendSummary && (
              <div className="flex items-center gap-1.5 mb-2">
                <trendSummary.Icon
                  className={`w-4 h-4 shrink-0 ${
                    trendSummary.deltaLabel.startsWith("+")
                      ? "text-[var(--clay)]"
                      : trendSummary.deltaLabel.startsWith("-")
                        ? "text-sky-300"
                        : "text-[var(--text-faint)]"
                  }`}
                />
                <span className="text-[13px] font-semibold">{trendSummary.label}</span>
                <span className="text-[13px] text-[var(--text-secondary)]">
                  ({trendSummary.deltaLabel})
                </span>
              </div>
            )}

            <svg
              viewBox={`0 0 ${CHART_W} ${CHART_H + 24}`}
              preserveAspectRatio="none"
              className="w-full block"
              style={{ height: CHART_H + 24 }}
            >
              <defs>
                <linearGradient id="sparkline-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--clay)" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="var(--clay)" stopOpacity="0" />
                </linearGradient>
              </defs>

              {/* Preenchimento sutil sob a curva */}
              <polygon points={sparkline.areaStr} fill="url(#sparkline-fill)" stroke="none" />

              {/* A linha de tendência em si */}
              <polyline
                points={sparkline.pointsStr}
                fill="none"
                stroke="var(--clay)"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Ponto, valor e horário mais alto — tudo dado real */}
              <circle cx={sparkline.maxPoint.x} cy={sparkline.maxPoint.y} r="2.5" fill="var(--clay)" />
              <text
                x={Math.min(Math.max(sparkline.maxPoint.x, 16), CHART_W - 16)}
                y={sparkline.maxPoint.y > 20 ? sparkline.maxPoint.y - 15 : sparkline.maxPoint.y + 13}
                textAnchor="middle"
                fontSize="9"
                fontWeight="600"
                fill="var(--text-primary)"
              >
                {Math.round(sparkline.maxPoint.value)}°
              </text>
              <text
                x={Math.min(Math.max(sparkline.maxPoint.x, 16), CHART_W - 16)}
                y={sparkline.maxPoint.y > 20 ? sparkline.maxPoint.y - 6 : sparkline.maxPoint.y + 22}
                textAnchor="middle"
                fontSize="7"
                fill="var(--text-faint)"
              >
                {nextHours[sparkline.maxPoint.index] && hourLabel(nextHours[sparkline.maxPoint.index].time)}
              </text>

              {/* Ponto, valor e horário mais baixo */}
              <circle cx={sparkline.minPoint.x} cy={sparkline.minPoint.y} r="2.5" fill="var(--text-faint)" />
              <text
                x={Math.min(Math.max(sparkline.minPoint.x, 16), CHART_W - 16)}
                y={sparkline.minPoint.y < CHART_H - 6 ? sparkline.minPoint.y + 15 : sparkline.minPoint.y - 15}
                textAnchor="middle"
                fontSize="9"
                fontWeight="600"
                fill="var(--text-faint)"
              >
                {Math.round(sparkline.minPoint.value)}°
              </text>
              <text
                x={Math.min(Math.max(sparkline.minPoint.x, 16), CHART_W - 16)}
                y={sparkline.minPoint.y < CHART_H - 6 ? sparkline.minPoint.y + 24 : sparkline.minPoint.y - 6}
                textAnchor="middle"
                fontSize="7"
                fill="var(--text-faint)"
              >
                {nextHours[sparkline.minPoint.index] && hourLabel(nextHours[sparkline.minPoint.index].time)}
              </text>
            </svg>

            <div className="flex justify-between text-[9.5px] text-[var(--text-faint)] mt-0.5">
              <span>Agora</span>
              {lastHour && <span>{hourLabel(lastHour.time)}</span>}
            </div>
          </div>
        )}

        <div className="flex items-center gap-1 text-[10.5px] text-[var(--text-faint)] mt-3">
          <RefreshCw className="w-3 h-3" />
          Atualizado {timeAgo(weather.fetchedAt)}{isAdmin && ` · ${sourceLabel}`}
        </div>
      </div>
    </div>
  );
}
