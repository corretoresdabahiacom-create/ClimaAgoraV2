import { useState } from "react";
import { Leaf, CalendarSearch, X } from "lucide-react";
import { getCurrentSeason, type SeasonIndex } from "../lib/seasonPhase";
import { InfoButton } from "./InfoButton";
import { cityToday } from "../lib/cityDate";

// Cores associadas a cada estação — só uso visual/decorativo, não afeta
// o cálculo em nada.
const SEASON_COLORS: Record<SeasonIndex, string> = {
  0: "#c17a5a", // Outono — terracota
  1: "#7ea8c4", // Inverno — azul frio
  2: "#8bc97a", // Primavera — verde
  3: "#e8b23d", // Verão — amarelo sol
};

const DAY_MS = 86_400_000;

function SeasonWheel({ current }: { current: SeasonIndex }) {
  // Diagrama técnico: círculo dividido em 4 quadrantes (um por
  // estação, na ordem real outono->inverno->primavera->verão), com o
  // quadrante da estação vigente destacado — representa de fato a
  // posição da Terra no ciclo orbital anual.
  const size = 64;
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 4;

  function quadrantPath(index: number): string {
    const startAngle = (index * 90 - 90) * (Math.PI / 180);
    const endAngle = ((index + 1) * 90 - 90) * (Math.PI / 180);
    const x1 = cx + r * Math.cos(startAngle);
    const y1 = cy + r * Math.sin(startAngle);
    const x2 = cx + r * Math.cos(endAngle);
    const y2 = cy + r * Math.sin(endAngle);
    return `M${cx},${cy} L${x1.toFixed(2)},${y1.toFixed(2)} A${r},${r} 0 0,1 ${x2.toFixed(2)},${y2.toFixed(2)} Z`;
  }

  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="w-14 h-14 shrink-0" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => (
        <path
          key={i}
          className={i === current ? "pulse" : undefined}
          d={quadrantPath(i)}
          fill={i === current ? SEASON_COLORS[i as SeasonIndex] : "currentColor"}
          fillOpacity={i === current ? 1 : 0.08}
          stroke="currentColor" strokeOpacity="0.15"
          strokeWidth="1"
        />
      ))}
      <circle cx={cx} cy={cy} r={4} fill="currentColor" opacity={0.85} />
    </svg>
  );
}

export function SeasonCard() {
  // Hoje na cidade (antes: data UTC, que já virava o dia às 21h).
  const todayStr = cityToday();
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [searching, setSearching] = useState(false);

  const targetDate = new Date(selectedDate + "T12:00:00Z");
  const info = getCurrentSeason(targetDate);
  const isToday = selectedDate === todayStr;

  const totalMs = info.endsAt.getTime() - info.startsAt.getTime();
  const elapsedMs = targetDate.getTime() - info.startsAt.getTime();
  const pct = Math.min(100, Math.max(0, (elapsedMs / totalMs) * 100));
  const daysLeft = Math.max(0, Math.ceil((info.endsAt.getTime() - targetDate.getTime()) / DAY_MS));

  const fmt = (d: Date) =>
    d
      .toLocaleDateString("pt-BR", { day: "numeric", month: "short", timeZone: "America/Sao_Paulo" })
      .replace(".", "")
      .replace(" de ", " ");

  return (
    <div className="px-5 mt-5">
      <div className="glass rounded-3xl p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Leaf className="w-4 h-4 text-white/65 shrink-0" />
            <p className="text-xs font-semibold text-white/65 uppercase tracking-wide truncate">
              Estação do ano{!isToday && ` · ${fmt(targetDate)}`}
            </p>
            <InfoButton title="Estação do ano">
              <p>
                Estação vigente no Hemisfério Sul, calculada pela astronomia real (data e hora
                exatas dos equinócios e solstícios de cada ano) — não por uma data fixa como
                "todo dia 21", que erra com frequência.
              </p>
              <p>Toque no calendário para ver a estação de qualquer outra data.</p>
            </InfoButton>
          </div>
          {isToday ? (
            <button
              onClick={() => setSearching((s) => !s)}
              className="h-8 min-w-8 px-2 -my-1.5 -mr-1.5 rounded-full flex items-center justify-center gap-1.5 text-sky-300 hover:bg-white/8 shrink-0"
              aria-label="Ver a estação em outra data"
              aria-expanded={searching}
            >
              <CalendarSearch className="w-4 h-4" />
              <span className="hidden sm:inline text-xs font-semibold">Outra data</span>
            </button>
          ) : (
            <button
              onClick={() => {
                setSelectedDate(todayStr);
                setSearching(false);
              }}
              className="flex items-center gap-1 text-xs font-semibold text-sky-300 shrink-0"
            >
              <X className="w-3.5 h-3.5" /> Hoje
            </button>
          )}
        </div>

        {searching && (
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            className="mt-3 w-full bg-black/25 rounded-lg px-3 py-2 text-sm outline-none animate-fade-in"
            aria-label="Data para ver a estação"
          />
        )}

        <div className="flex items-center gap-4 mt-3">
          <SeasonWheel current={info.season} />

          <div className="flex-1 min-w-0">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-lg font-semibold leading-tight">{info.name}</p>
              <p className="text-xs text-white/65 shrink-0">
                {daysLeft === 0 ? "termina hoje" : daysLeft === 1 ? "falta 1 dia" : `faltam ${daysLeft} dias`}
              </p>
            </div>

            <div className="h-1.5 w-full rounded-full bg-black/25 overflow-hidden mt-2">
              <div
                className="grow-x h-full rounded-full"
                style={{ width: `${pct}%`, background: SEASON_COLORS[info.season] }}
              />
            </div>

            <div className="flex justify-between gap-2 text-xs text-white/65 mt-1.5">
              <span>{fmt(info.startsAt)}</span>
              <span className="text-right">
                {info.nextSeasonName} em {fmt(info.nextSeasonStartsAt)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
