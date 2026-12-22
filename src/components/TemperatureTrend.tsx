import { useEffect, useRef } from "react";
import { Droplets, Minus, TrendingDown, TrendingUp } from "lucide-react";
import type { HourlyPoint } from "../types";

// "Tendência de agora" — como a temperatura REAL prevista (Open-Meteo,
// mesmo dado da Previsão Horária) vai se comportar nas próximas horas.
//
// Por que foi refeito:
// - O gráfico antigo era um SVG com preserveAspectRatio="none": no
//   desktop, largo, os números (34°, 14h) ficavam esticados e em cima da
//   linha. Agora só a LINHA fica no SVG esticável; números, pontos e
//   horários são HTML posicionado por porcentagem — nunca distorcem.
// - A frase antiga comparava "agora" com "daqui a 24h" ("vai esfriar
//   -1°") e escondia que no meio a temperatura cai 12° e volta a subir.
//   Agora a frase descreve os dois extremos reais, na ordem em que
//   acontecem.

const PLOT_TOP = 24; // espaço para o rótulo da máxima acima do ponto
const PLOT_BOTTOM = 26; // espaço para o rótulo da mínima abaixo do ponto
const PLOT_HEIGHT = 56; // altura útil da linha
const CHART_HEIGHT = PLOT_TOP + PLOT_HEIGHT + PLOT_BOTTOM;

function hourOf(iso: string): number {
  return Number(iso.split("T")[1]?.slice(0, 2) ?? 0);
}

function dateOf(iso: string): string {
  return iso.split("T")[0] ?? "";
}

// "às 14h", "à 1h", "amanhã às 5h" — o horário vem direto da string ISO
// local do Open-Meteo, sem conversão de fuso.
function when(point: HourlyPoint, first: HourlyPoint): string {
  const h = hourOf(point.time);
  const prep = h === 0 || h === 1 ? "à" : "às";
  const tomorrow = dateOf(point.time) !== dateOf(first.time) ? "amanhã " : "";
  return `${tomorrow}${prep} ${h}h`;
}

type Direction = "up" | "down" | "flat";

function describe(points: HourlyPoint[]): { text: string; direction: Direction } {
  const temps = points.map((p) => p.temp);
  const max = Math.max(...temps);
  const min = Math.min(...temps);
  const maxIdx = temps.indexOf(max);
  const minIdx = temps.indexOf(min);
  const first = points[0];
  const last = temps[temps.length - 1];
  const r = (n: number) => Math.round(n);

  if (max - min < 2) {
    return { text: `Estável, entre ${r(min)}° e ${r(max)}°`, direction: "flat" };
  }

  // Agora já é (praticamente) o pico ou o vale do período.
  const nowIsMax = temps[0] >= max - 0.5;
  const nowIsMin = temps[0] <= min + 0.5;

  if (nowIsMax) {
    const rebound = last - min >= 2 ? ", depois volta a subir" : "";
    return { text: `Vai esfriar até ${r(min)}° ${when(points[minIdx], first)}${rebound}`, direction: "down" };
  }
  if (nowIsMin) {
    const drop = max - last >= 2 ? ", depois volta a esfriar" : "";
    return { text: `Vai esquentar até ${r(max)}° ${when(points[maxIdx], first)}${drop}`, direction: "up" };
  }
  if (maxIdx < minIdx) {
    return {
      text: `Sobe até ${r(max)}° ${when(points[maxIdx], first)} e cai até ${r(min)}° ${when(points[minIdx], first)}`,
      direction: "up",
    };
  }
  return {
    text: `Cai até ${r(min)}° ${when(points[minIdx], first)} e sobe até ${r(max)}° ${when(points[maxIdx], first)}`,
    direction: "down",
  };
}

// Frase sobre chuva a partir da probabilidade real por hora. Só afirma
// "improvável" quando TODAS as horas estão abaixo de 10%.
function rainNote(points: HourlyPoint[]): string | null {
  // Horas sem dado ficam de fora; se faltar alguma, não dá para afirmar
  // "improvável" (só o que os dados mostram de fato).
  const known = points.filter((p) => p.precipitationProbability != null);
  if (known.length === 0) return null;
  let best = known[0];
  for (const p of known) if (p.precipitationProbability! > best.precipitationProbability!) best = p;
  const pop = best.precipitationProbability!;
  if (pop >= 30) {
    return `Chuva: até ${Math.round(pop)}% de chance ${when(best, points[0])}`;
  }
  if (pop < 10 && known.length === points.length) return "Chuva improvável nas próximas horas";
  return null;
}

// Rótulo HTML preso a um ponto do gráfico, sem vazar pela borda.
function edgeAlign(xPct: number): string {
  if (xPct < 8) return "translateX(-4px)";
  if (xPct > 92) return "translateX(calc(-100% + 4px))";
  return "translateX(-50%)";
}

export function TemperatureTrend({ hourly, hours = 24 }: { hourly: HourlyPoint[]; hours?: number }) {
  const points = hourly.slice(0, hours);
  const chartRef = useRef<HTMLDivElement>(null);
  const hasChart = points.length >= 2;

  // Saiu da tela e voltou: o traço recomeça da esquerda.
  useEffect(() => {
    const box = chartRef.current;
    if (!box) return;
    const io = new IntersectionObserver(([e]) => box.querySelector("svg")?.classList.toggle("draw", e.isIntersecting));
    io.observe(box);
    return () => io.disconnect();
  }, [hasChart]);

  if (!hasChart) return null;

  const temps = points.map((p) => p.temp);
  const max = Math.max(...temps);
  const min = Math.min(...temps);
  const span = Math.max(max - min, 1);
  const maxIdx = temps.indexOf(max);
  const minIdx = temps.indexOf(min);
  const flat = max - min < 2;

  const xPct = (i: number) => (i / (points.length - 1)) * 100;
  const yPx = (t: number) => PLOT_TOP + (1 - (t - min) / span) * PLOT_HEIGHT;

  const linePts = points.map((p, i) => `${xPct(i).toFixed(2)},${yPx(p.temp).toFixed(1)}`).join(" ");
  const areaPts = `0,${PLOT_TOP + PLOT_HEIGHT} ${linePts} 100,${PLOT_TOP + PLOT_HEIGHT}`;

  const { text, direction } = describe(points);
  const rain = rainNote(points);
  const Icon = direction === "up" ? TrendingUp : direction === "down" ? TrendingDown : Minus;
  const iconColor =
    direction === "up" ? "text-[var(--clay)]" : direction === "down" ? "text-sky-300" : "text-[var(--text-secondary)]";

  // Marcas do eixo a cada 6 horas.
  const ticks = [0, 6, 12, 18, points.length - 1].filter((i, k, arr) => i < points.length && arr.indexOf(i) === k);

  return (
    <div className="mt-5 pt-4 border-t border-[var(--border-soft)]">
      <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
        <span>Tendência de agora</span>
        <span className="font-medium normal-case tracking-normal text-[var(--text-faint)]">
          próximas {points.length}h
        </span>
      </div>

      <div className="flex items-start gap-2 mt-2">
        <Icon className={`w-[18px] h-[18px] mt-px shrink-0 ${iconColor}`} />
        <p className="text-[14.5px] font-semibold leading-snug [text-wrap:balance]">{text}</p>
      </div>
      {rain && (
        <p className="flex items-center gap-2 mt-1.5 text-[12px] text-[var(--text-secondary)]">
          <Droplets className="w-[18px] h-3.5 text-sky-300 shrink-0" />
          {rain}
        </p>
      )}

      <div ref={chartRef} className="relative mt-2" style={{ height: CHART_HEIGHT }}>
        {/* Linhas-guia verticais nas marcas de horário */}
        {ticks.map((i) => (
          <div
            key={`g${i}`}
            className="absolute w-px bg-white/[0.06]"
            style={{ left: `${xPct(i)}%`, top: PLOT_TOP - 6, height: PLOT_HEIGHT + 12 }}
          />
        ))}

        <svg
          viewBox={`0 0 100 ${CHART_HEIGHT}`}
          preserveAspectRatio="none"
          className="draw absolute inset-0 w-full h-full overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ff7a1a" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#ffb21a" stopOpacity="0.25" />
            </linearGradient>
          </defs>
          <polygon points={areaPts} fill="url(#trend-fill)" />
          <polyline
            points={linePts}
            fill="none"
            stroke="#ff8a2a"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        {/* "Agora" — onde a curva começa */}
        <div
          className="absolute w-2.5 h-2.5 rounded-full bg-[var(--text-primary)] ring-[3px] ring-[var(--card)] -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${xPct(0)}%`, top: yPx(temps[0]) }}
        />

        {!flat && (
          <>
            {/* Máxima */}
            <div
              className="absolute w-2.5 h-2.5 rounded-full bg-[var(--clay)] ring-[3px] ring-[var(--card)] -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${xPct(maxIdx)}%`, top: yPx(max) }}
            />
            <div
              className="absolute whitespace-nowrap text-xs leading-none font-semibold text-[var(--text-primary)]"
              style={{ left: `${xPct(maxIdx)}%`, top: yPx(max) - 20, transform: edgeAlign(xPct(maxIdx)) }}
            >
              {Math.round(max)}°{" "}
              <span className="font-normal text-[var(--text-secondary)]">{hourOf(points[maxIdx].time)}h</span>
            </div>

            {/* Mínima */}
            <div
              className="absolute w-2.5 h-2.5 rounded-full bg-sky-300 ring-[3px] ring-[var(--card)] -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${xPct(minIdx)}%`, top: yPx(min) }}
            />
            <div
              className="absolute whitespace-nowrap text-xs leading-none font-semibold text-sky-200"
              style={{ left: `${xPct(minIdx)}%`, top: yPx(min) + 10, transform: edgeAlign(xPct(minIdx)) }}
            >
              {Math.round(min)}°{" "}
              <span className="font-normal text-[var(--text-secondary)]">{hourOf(points[minIdx].time)}h</span>
            </div>
          </>
        )}
      </div>

      {/* Eixo de horários */}
      <div className="relative h-4 text-xs text-[var(--text-faint)]">
        {ticks.map((i) => (
          <span
            key={`t${i}`}
            className="absolute top-0 whitespace-nowrap"
            style={{
              left: `${xPct(i)}%`,
              transform: i === 0 ? "none" : i === points.length - 1 ? "translateX(-100%)" : "translateX(-50%)",
            }}
          >
            {i === 0 ? "Agora" : `${hourOf(points[i].time)}h`}
          </span>
        ))}
      </div>
    </div>
  );
}
