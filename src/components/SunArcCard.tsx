import { useEffect, useState } from "react";
import { Sunrise, Sunset, Moon, MoonStar } from "lucide-react";
import { computeSky, type SkyEvent, type SkyKind, type SkyState } from "../lib/skyEvents";
import { InfoButton } from "./InfoButton";

// De dia: "Nascer e Pôr do Sol", com o Sol no arco pela posição real do
// dia. Depois do pôr do sol (e antes do nascer): "Nascer da Lua", com a
// Lua no arco entre o nascer e o pôr dela, desenhada na fase real como é
// vista do Hemisfério Sul.
//
// Embaixo, UMA linha do tempo com os próximos 4 eventos (nascer/pôr do Sol
// e da Lua) em ordem cronológica — cada horário aparece uma vez só. O arco
// não repete horários: mostra quanto falta ("se põe em 4h08").
//
// A Lua NÃO nasce sempre logo depois do pôr do Sol: isso só acontece na
// Lua cheia. A cada dia ela nasce cerca de 50 minutos mais tarde; perto
// da Lua nova, nasce e se põe junto com o Sol. O card mostra a relação
// real do dia.
//
// Cálculos em src/lib/skyEvents.ts (Astronomy Engine, conferido com o
// USNO). A biblioteca é carregada só quando o card aparece.

type AstroModule = typeof import("astronomy-engine");

const NAMES: Record<SkyKind, string> = {
  sunrise: "Nascer do Sol",
  sunset: "Pôr do Sol",
  moonrise: "Nascer da Lua",
  moonset: "Pôr da Lua",
};

function KindIcon({ kind, className = "w-4 h-4" }: { kind: SkyKind; className?: string }) {
  if (kind === "sunrise") return <Sunrise className={`${className} text-amber-300`} />;
  if (kind === "sunset") return <Sunset className={`${className} text-orange-300`} />;
  if (kind === "moonrise") return <MoonStar className={`${className} text-slate-100`} />;
  return <Moon className={`${className} text-slate-400`} />;
}

// Arco: semicírculo de (20,90) a (180,90), raio 80.
function arcPoint(progress: number) {
  const p = Math.min(1, Math.max(0, progress));
  const angle = Math.PI - p * Math.PI;
  return { x: 100 + 80 * Math.cos(angle), y: 90 - 80 * Math.sin(angle) };
}

function fmtDuration(ms: number): string {
  const min = Math.max(0, Math.round(ms / 60_000));
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, "0")}`;
}

// Lua desenhada na fase real. `phaseAngle`: 0 nova, 90 quarto crescente,
// 180 cheia, 270 quarto minguante. No Hemisfério Sul a parte iluminada da
// crescente fica à ESQUERDA (o contrário das figuras do Hemisfério Norte).
function MoonGlyph({
  x,
  y,
  r,
  phaseAngle,
  illumination,
  southern,
  dim,
}: {
  x: number;
  y: number;
  r: number;
  phaseAngle: number;
  illumination: number;
  southern: boolean;
  dim?: boolean;
}) {
  const waxing = phaseAngle < 180;
  const mirror = waxing === southern;
  const f = Math.min(1, Math.max(0, illumination));
  const rx = Math.abs(2 * f - 1) * r;
  const sweep = f > 0.5 ? 1 : 0;
  const lit =
    f < 0.01
      ? null
      : f > 0.99
        ? `M ${x} ${y - r} A ${r} ${r} 0 1 1 ${x} ${y + r} A ${r} ${r} 0 1 1 ${x} ${y - r} Z`
        : `M ${x} ${y - r} A ${r} ${r} 0 0 1 ${x} ${y + r} A ${rx} ${r} 0 0 ${sweep} ${x} ${y - r} Z`;

  return (
    <g opacity={dim ? 0.45 : 1}>
      <circle cx={x} cy={y} r={r + 5} fill="rgba(245,241,234,0.10)" />
      <circle cx={x} cy={y} r={r} fill="rgba(255,255,255,0.10)" stroke="rgba(255,255,255,0.35)" strokeWidth="0.6" />
      {lit && <path d={lit} fill="#f5f1ea" transform={mirror ? `translate(${2 * x} 0) scale(-1 1)` : undefined} />}
    </g>
  );
}

function TimelineItem({ ev, first }: { ev: SkyEvent; first: boolean }) {
  return (
    <li className="relative flex flex-col items-center text-center min-w-0">
      {/* Linha ligando ao evento anterior */}
      {!first && <span className="absolute top-[15px] right-1/2 w-full h-px bg-white/12" aria-hidden="true" />}
      <span className="relative z-10 w-[30px] h-[30px] rounded-full bg-[var(--card-raised)] border border-white/10 flex items-center justify-center">
        <KindIcon kind={ev.kind} />
      </span>
      <span className="text-[10px] text-white/50 leading-tight mt-1.5">{NAMES[ev.kind]}</span>
      <span className="text-[14px] font-semibold tabular-nums leading-tight mt-0.5">{ev.label}</span>
      <span className="text-[10px] text-white/40 leading-tight">{ev.day}</span>
    </li>
  );
}

function relationText(sky: SkyState): string | null {
  const d = sky.moonriseVsSunsetMin;
  if (d == null) return null;
  const verb = sky.moon.up ? "nasceu" : "nasce";
  if (Math.abs(d) <= 40) return `Hoje a Lua ${verb} praticamente junto com o pôr do Sol.`;
  if (d > 0) return `Hoje a Lua ${verb} ${fmtDuration(d * 60_000)} depois do pôr do Sol.`;
  return `Hoje a Lua ${verb} de dia, antes do pôr do Sol — ela acompanha o Sol quando está perto da Lua nova.`;
}

export function SunArcCard({
  sunrise,
  sunset,
  lat,
  lon,
}: {
  sunrise: string | null;
  sunset: string | null;
  lat: number;
  lon: number;
}) {
  const [astro, setAstro] = useState<AstroModule | null>(null);
  const [astroFailed, setAstroFailed] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    let off = false;
    import("astronomy-engine")
      .then((m) => !off && setAstro(m))
      .catch(() => !off && setAstroFailed(true));
    // Atualiza a cada minuto — o card muda sozinho para "Nascer da Lua"
    // quando o sol se põe.
    const id = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => {
      off = true;
      clearInterval(id);
    };
  }, []);

  if (!sunrise || !sunset) return null;

  let sky: SkyState | null = null;
  if (astro) {
    try {
      sky = computeSky(astro, { lat, lon, sunrise, nowMs });
    } catch {
      sky = null;
    }
  }

  // Sem a biblioteca (carregando ou falhou): só o Sol, com os horários do
  // Open-Meteo, como antes.
  if (!sky) {
    const riseMs = new Date(sunrise).getTime();
    const setMs = new Date(sunset).getTime();
    const isDay = nowMs >= riseMs && nowMs <= setMs;
    const pos = arcPoint((nowMs - riseMs) / (setMs - riseMs));
    return (
      <div className="px-5 mt-5">
        <div className="glass rounded-3xl p-4">
          <p className="text-[11px] font-semibold text-white/50 uppercase tracking-wide mb-2">Nascer e Pôr do Sol</p>
          <svg viewBox="0 0 200 100" className="w-full h-24" aria-hidden="true">
            <path d="M 20 90 A 80 80 0 0 1 180 90" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="2" strokeDasharray="4 4" />
            {isDay && <circle cx={pos.x} cy={pos.y} r="7" fill="#fbbf24" />}
          </svg>
          <div className="flex justify-between text-sm -mt-2">
            <span className="flex items-center gap-1.5"><Sunrise className="w-4 h-4 text-amber-300" />{sunrise.slice(11, 16)}</span>
            <span className="flex items-center gap-1.5"><Sunset className="w-4 h-4 text-orange-300" />{sunset.slice(11, 16)}</span>
          </div>
          {astroFailed && <p className="text-[10px] text-white/40 mt-2">Horários da Lua indisponíveis no momento.</p>}
        </div>
      </div>
    );
  }

  const night = !sky.isDay;
  const { moon } = sky;
  const southern = lat < 0;
  const sunPos = sky.sun.progress != null ? arcPoint(sky.sun.progress) : null;
  const moonPos = moon.up && moon.progress != null ? arcPoint(moon.progress) : null;

  // Legenda do arco, relativa (sem repetir os horários da linha do tempo).
  let caption: string;
  if (!night) {
    caption = sky.sun.setMs != null ? `Sol no céu · se põe em ${fmtDuration(sky.sun.setMs - nowMs)}` : "Sol no céu";
  } else if (moon.up) {
    caption = moon.setMs != null ? `Lua no céu · se põe em ${fmtDuration(moon.setMs - nowMs)}` : "Lua no céu";
  } else {
    caption = moon.riseMs != null ? `A Lua nasce em ${fmtDuration(moon.riseMs - nowMs)}` : "Lua abaixo do horizonte";
  }
  const relation = relationText(sky);

  return (
    <div className="px-5 mt-5">
      <div className="glass rounded-3xl p-4">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <p className="text-[11px] font-semibold text-white/50 uppercase tracking-wide">
              {night ? "Nascer da Lua" : "Nascer e Pôr do Sol"}
            </p>
            <InfoButton title={night ? "Nascer da Lua" : "Nascer e Pôr do Sol"}>
              <p>
                De dia o arco mostra o caminho do Sol; depois que ele se põe, mostra o caminho da Lua,
                desenhada na fase real como é vista do Brasil.
              </p>
              <p>
                A Lua não nasce sempre logo depois do pôr do Sol: isso só acontece na Lua cheia. A cada
                dia ela nasce cerca de 50 minutos mais tarde. Perto da Lua nova, ela nasce e se põe junto
                com o Sol, e fica invisível no clarão do dia.
              </p>
              <p>
                Horários calculados pela astronomia (biblioteca Astronomy Engine), conferidos com o
                Observatório Naval dos EUA, no fuso da cidade.
              </p>
            </InfoButton>
          </div>
          <p className="text-[10.5px] text-white/55 text-right">
            {moon.name} · {Math.round(moon.illumination * 100)}%
          </p>
        </div>

        <svg viewBox="0 0 200 100" className="w-full h-24 overflow-visible" aria-hidden="true">
          <path
            d="M 20 90 A 80 80 0 0 1 180 90"
            fill="none"
            stroke={night ? "rgba(214,226,255,0.18)" : "rgba(255,255,255,0.15)"}
            strokeWidth="2"
            strokeDasharray="4 4"
          />
          <circle cx="20" cy="90" r="3" fill="rgba(255,255,255,0.4)" />
          <circle cx="180" cy="90" r="3" fill="rgba(255,255,255,0.4)" />

          {!night && sunPos && (
            <circle cx={sunPos.x} cy={sunPos.y} r="7" fill="#fbbf24">
              <animate attributeName="opacity" values="0.85;1;0.85" dur="3s" repeatCount="indefinite" />
            </circle>
          )}

          {night &&
            (moonPos ? (
              <MoonGlyph
                x={moonPos.x}
                y={moonPos.y}
                r={9}
                phaseAngle={moon.phaseAngle}
                illumination={moon.illumination}
                southern={southern}
              />
            ) : (
              <MoonGlyph
                x={20}
                y={76}
                r={9}
                phaseAngle={moon.phaseAngle}
                illumination={moon.illumination}
                southern={southern}
                dim
              />
            ))}
        </svg>

        <p className="-mt-1 text-center text-[11.5px] text-white/65">{caption}</p>

        {sky.timeline.some((e) => !e.past) && (
          <div className="mt-4 pt-3 border-t border-white/8">
            <p className="text-[10px] font-semibold text-white/45 uppercase tracking-wide mb-2.5">Em seguida</p>
            <ol className="grid grid-cols-4 gap-1">
              {sky.timeline
                .filter((e) => !e.past)
                .map((e, i) => (
                  <TimelineItem key={`${e.kind}-${e.ms}`} ev={e} first={i === 0} />
                ))}
            </ol>
            {relation && <p className="text-[11px] text-white/50 mt-3 text-center">{relation}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
