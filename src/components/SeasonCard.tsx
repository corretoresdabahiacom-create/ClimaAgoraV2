import { useState } from "react";
import { Leaf, CalendarSearch } from "lucide-react";
import { getCurrentSeason, type SeasonIndex } from "../lib/seasonPhase";

// Cores associadas a cada estação — só uso visual/decorativo, não afeta
// o cálculo em nada.
const SEASON_COLORS: Record<SeasonIndex, string> = {
  0: "#c17a5a", // Outono — terracota
  1: "#7ea8c4", // Inverno — azul frio
  2: "#8bc97a", // Primavera — verde
  3: "#e8b23d", // Verão — amarelo sol
};

function SeasonWheel({ current }: { current: SeasonIndex }) {
  // Diagrama técnico: círculo dividido em 4 quadrantes (um por
  // estação, na ordem real outono->inverno->primavera->verão), com o
  // quadrante da estação vigente destacado — não é uma ilustração
  // decorativa aleatória, representa de fato a posição da Terra no
  // ciclo orbital anual.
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
    <svg viewBox={`0 0 ${size} ${size}`} className="w-16 h-16 shrink-0">
      {[0, 1, 2, 3].map((i) => (
        <path
          key={i}
          d={quadrantPath(i)}
          fill={i === current ? SEASON_COLORS[i as SeasonIndex] : "rgba(255,255,255,0.08)"}
          stroke="rgba(255,255,255,0.15)"
          strokeWidth="1"
        />
      ))}
      <circle cx={cx} cy={cy} r={4} fill="#fff" opacity={0.85} />
    </svg>
  );
}

export function SeasonCard() {
  const todayStr = new Date().toISOString().split("T")[0];
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [searching, setSearching] = useState(false);

  const targetDate = new Date(selectedDate + "T12:00:00Z");
  const info = getCurrentSeason(targetDate);
  const isToday = selectedDate === todayStr;

  const totalMs = info.endsAt.getTime() - info.startsAt.getTime();
  const elapsedMs = targetDate.getTime() - info.startsAt.getTime();
  const pct = Math.min(100, Math.max(0, (elapsedMs / totalMs) * 100));

  const fmt = (d: Date) =>
    d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", timeZone: "America/Sao_Paulo" });

  return (
    <div className="px-5 mt-5">
      <div className="glass rounded-3xl p-4 flex flex-col items-center text-center">
        <div className="flex items-center gap-1.5 mb-3 self-stretch justify-center relative">
          <Leaf className="w-4 h-4 text-white/50" />
          <p className="text-[11px] font-semibold text-white/50 uppercase tracking-wide">
            Estação do Ano {!isToday && `· ${fmt(targetDate)}`}
          </p>
          <button
            onClick={() => setSearching((s) => !s)}
            aria-label="Ver estação em outra data"
            className={`absolute right-0 w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition ${
              searching ? "bg-sky-400/30 text-sky-300" : "bg-white/10 text-white/60 hover:bg-white/20"
            }`}
          >
            <CalendarSearch className="w-3 h-3" />
          </button>
        </div>

        {searching && (
          <div className="flex items-center gap-2 mb-3 animate-fade-in">
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-black/25 rounded-lg px-2.5 py-1.5 text-xs outline-none"
            />
            {!isToday && (
              <button
                onClick={() => setSelectedDate(todayStr)}
                className="text-[11px] text-white/55 underline"
              >
                Voltar a hoje
              </button>
            )}
          </div>
        )}

        <SeasonWheel current={info.season} />

        <p className="text-base font-semibold mt-2">{info.name}</p>
        <p className="text-xs text-white/50">Hemisfério Sul</p>

        <div className="h-1.5 w-full rounded-full bg-black/25 overflow-hidden mt-3">
          <div
            className="h-full rounded-full"
            style={{ width: `${pct}%`, background: SEASON_COLORS[info.season] }}
          />
        </div>

        <p className="text-[11px] text-white/55 mt-2">
          De {fmt(info.startsAt)} até {fmt(info.endsAt)}
        </p>
        <p className="text-[11px] text-white/60 mt-1">
          Próxima: {info.nextSeasonName} em {fmt(info.nextSeasonStartsAt)}
        </p>

        <p className="text-[10px] text-white/40 mt-3">
          Calculado por astronomia real (equinócios/solstícios), não por data fixa
        </p>
      </div>
    </div>
  );
}
