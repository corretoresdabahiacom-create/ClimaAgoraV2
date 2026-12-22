import { useState } from "react";
import { Moon as MoonIcon, CalendarSearch } from "lucide-react";
import { getMoonPhase, getNextPhaseDates, getPhaseRange } from "../lib/moonPhase";
import { cityToday } from "../lib/cityDate";

function MoonIllustration({ phase, southern }: { phase: number; southern: boolean }) {
  const r = 32;
  const cx = 40;
  const cy = 40;
  const k = Math.cos(2 * Math.PI * phase);
  const terminatorRx = Math.abs(k) * r;
  const wanning = phase > 0.5;

  return (
    <svg viewBox="0 0 80 80" className="float w-16 h-16">
      <circle cx={cx} cy={cy} r={r} fill="currentColor" fillOpacity="0.08" />
      <clipPath id="moon-clip">
        <circle cx={cx} cy={cy} r={r} />
      </clipPath>
      {/* No Hemisfério Sul a Lua crescente tem o lado ESQUERDO iluminado:
          o desenho (feito para o Norte) é espelhado. */}
      <g clipPath="url(#moon-clip)" transform={southern ? "translate(80 0) scale(-1 1)" : undefined}>
        <rect x={k >= 0 ? cx : cx - r} y={cy - r} width={r} height={r * 2} style={{ fill: "var(--moon-lit)" }} />
        <ellipse
          cx={cx}
          cy={cy}
          rx={terminatorRx}
          ry={r}
          style={{ fill: k >= 0 === wanning ? "var(--moon-dark)" : "var(--moon-lit)" }}
        />
      </g>
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="currentColor" strokeOpacity="0.15" strokeWidth="1" />
    </svg>
  );
}

export function MoonPhaseCard({ southern = true }: { southern?: boolean }) {
  // Hoje na cidade (antes: data UTC, que já virava o dia às 21h).
  const todayStr = cityToday();
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [searching, setSearching] = useState(false);

  const targetDate = new Date(selectedDate + "T12:00:00");
  const info = getMoonPhase(targetDate);
  const { nextNewMoon, nextFullMoon } = getNextPhaseDates(targetDate);
  const phaseRange = getPhaseRange(targetDate);
  const isToday = selectedDate === todayStr;

  const fmt = (d: Date) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });

  return (
    <div className="px-5 mt-5">
      <div className="glass rounded-3xl p-4 flex flex-col items-center text-center">
        <p className="text-xs font-semibold text-white/65 uppercase tracking-wide mb-3">
          Fase da Lua {!isToday && `· ${fmt(targetDate)}`}
        </p>

        <MoonIllustration phase={info.phase} southern={southern} />

        <p className="text-base font-semibold mt-2">{info.name}</p>
        <p className="text-xs text-white/65">{info.illumination}% iluminada</p>

        <div className="flex items-center gap-2 bg-white/5 rounded-full px-3 py-1.5 mt-3">
          <span className="text-xs text-white/65">Esta fase vai de</span>
          <span className="text-xs font-semibold text-white/90">{fmt(phaseRange.start)}</span>
          <span className="text-xs text-white/65">até</span>
          <span className="text-xs font-semibold text-white/90">{fmt(phaseRange.end)}</span>
        </div>

        <div className="flex gap-4 mt-2 text-xs text-white/60">
          <span>🌑 Nova: {fmt(nextNewMoon)}</span>
          <span>🌕 Cheia: {fmt(nextFullMoon)}</span>
        </div>

        <button
          onClick={() => setSearching((s) => !s)}
          className="flex items-center gap-1.5 text-xs text-sky-300 font-semibold mt-3"
        >
          <CalendarSearch className="w-3.5 h-3.5" />
          Ver lua em outra data
        </button>

        {searching && (
          <div className="flex items-center gap-2 mt-2.5 animate-fade-in">
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-black/25 rounded-lg px-2.5 py-1.5 text-xs outline-none"
            />
            {!isToday && (
              <button
                onClick={() => setSelectedDate(todayStr)}
                className="text-xs text-white/65 underline"
              >
                Voltar a hoje
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
