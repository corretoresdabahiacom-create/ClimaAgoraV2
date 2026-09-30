import { useEffect, useId, useState } from "react";
import { Sun, Moon } from "lucide-react";
import { computeSky, type Cycle, type SkyState, type SkyTime } from "../lib/skyEvents";
import { InfoButton } from "./InfoButton";

// De dia — "Nascer e Pôr do Sol":
//   arco com o Sol (nasceu / se põe hoje) · linha "Lua" (nasce / se põe)
//   · linha "Sol · próximo dia".
// À noite — "Nascer da Lua":
//   arco com a Lua do período (nasce / se põe) · linha "Sol" (nasce / se
//   põe) · linha "Lua · próximo dia".
// Cada ciclo aparece uma única vez. Cálculos em src/lib/skyEvents.ts
// (Astronomy Engine, conferido com o USNO), carregados só quando o card
// aparece.

type AstroModule = typeof import("astronomy-engine");

// Arco: semicírculo de (20,92) a (180,92), raio 80.
const ARC_Y = 92;
function arcPoint(progress: number) {
  const p = Math.min(1, Math.max(0, progress));
  const angle = Math.PI - p * Math.PI;
  return { x: 100 + 80 * Math.cos(angle), y: ARC_Y - 80 * Math.sin(angle) };
}

function fmtDuration(ms: number): string {
  const min = Math.max(0, Math.round(ms / 60_000));
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, "0")}`;
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!mq) return;
    const on = () => setReduced(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return reduced;
}

// Sol: núcleo com gradiente, halo e 12 raios (alternando longos e curtos)
// girando devagar.
function SunGlyph({ x, y, uid, animate }: { x: number; y: number; uid: string; animate: boolean }) {
  const rays = Array.from({ length: 12 }, (_, i) => {
    const a = (i * Math.PI) / 6;
    const r1 = 10.5;
    const r2 = i % 2 === 0 ? 16 : 13.5;
    return { x1: x + r1 * Math.cos(a), y1: y + r1 * Math.sin(a), x2: x + r2 * Math.cos(a), y2: y + r2 * Math.sin(a) };
  });
  return (
    <g>
      <circle cx={x} cy={y} r={24} fill={`url(#${uid}-sunhalo)`}>
        {animate && <animate attributeName="r" values="22;25;22" dur="4s" repeatCount="indefinite" />}
      </circle>
      <g stroke="#fbbf24" strokeWidth="1.6" strokeLinecap="round">
        {rays.map((r, i) => (
          <line key={i} {...r} opacity={i % 2 === 0 ? 0.95 : 0.7} />
        ))}
        {animate && (
          <animateTransform
            attributeName="transform"
            type="rotate"
            from={`0 ${x} ${y}`}
            to={`360 ${x} ${y}`}
            dur="40s"
            repeatCount="indefinite"
          />
        )}
      </g>
      <circle cx={x} cy={y} r={8} fill={`url(#${uid}-suncore)`} />
    </g>
  );
}

// Lua na fase real, com brilho proporcional à parte iluminada. No
// Hemisfério Sul a crescente é iluminada pela ESQUERDA.
function MoonGlyph({
  x,
  y,
  r,
  phaseAngle,
  illumination,
  southern,
  uid,
  dim,
  animate,
}: {
  x: number;
  y: number;
  r: number;
  phaseAngle: number;
  illumination: number;
  southern: boolean;
  uid: string;
  dim?: boolean;
  animate: boolean;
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
  const glow = 0.25 + 0.75 * f; // Lua cheia brilha mais

  return (
    <g opacity={dim ? 0.4 : 1}>
      <circle cx={x} cy={y} r={r * 2.8} fill={`url(#${uid}-moonhalo)`} opacity={glow}>
        {animate && !dim && (
          <animate attributeName="opacity" values={`${glow};${glow * 0.75};${glow}`} dur="5s" repeatCount="indefinite" />
        )}
      </circle>
      <circle cx={x} cy={y} r={r} fill="rgba(160,170,190,0.16)" stroke="currentColor" strokeOpacity="0.25" strokeWidth="0.5" />
      {lit && (
        <path
          d={lit}
          fill={`url(#${uid}-moonlit)`}
          filter={`url(#${uid}-moonblur)`}
          transform={mirror ? `translate(${2 * x} 0) scale(-1 1)` : undefined}
        />
      )}
    </g>
  );
}

// Estrelas fixas (posições determinísticas) para o arco da noite.
const STARS = [
  [34, 30, 0.9],
  [58, 14, 0.7],
  [88, 22, 0.6],
  [124, 10, 0.8],
  [152, 26, 0.7],
  [172, 50, 0.6],
  [46, 58, 0.5],
  [142, 62, 0.5],
  [104, 44, 0.4],
] as const;

function TimeCell({
  verbPast,
  verbFuture,
  t,
  align,
}: {
  verbPast: string;
  verbFuture: string;
  t: SkyTime | null;
  align: "left" | "right";
}) {
  return (
    <div className={align === "right" ? "text-right" : "text-left"}>
      <p className="text-xs text-white/65 leading-tight">{t?.past ? verbPast : verbFuture}</p>
      <p className="text-[15px] font-semibold tabular-nums leading-tight">{t ? t.label : "—"}</p>
      <p className="text-xs text-white/65 leading-tight">{t ? t.day : ""}</p>
    </div>
  );
}

function CycleRow({ title, body, cycle }: { title: string; body: "sun" | "moon"; cycle: Cycle }) {
  const Icon = body === "sun" ? Sun : Moon;
  return (
    <div className="grid grid-cols-[1fr_auto_auto] items-center gap-x-5 py-2.5">
      <div className="flex items-center gap-2 min-w-0">
        <span
          className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
            body === "sun" ? "bg-amber-400/12 text-amber-300" : "bg-slate-200/10 text-slate-100"
          }`}
        >
          <Icon className="w-4 h-4" />
        </span>
        <span className="text-[12px] text-white/70 truncate">{title}</span>
      </div>
      <TimeCell verbPast="nasceu" verbFuture="nasce" t={cycle.rise} align="right" />
      <TimeCell verbPast="se pôs" verbFuture="se põe" t={cycle.set} align="right" />
    </div>
  );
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
  const uid = useId().replace(/:/g, "");
  const reduced = useReducedMotion();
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

  const defs = (
    <defs>
      <radialGradient id={`${uid}-suncore`} cx="40%" cy="40%" r="65%">
        <stop offset="0%" stopColor="#fff7d1" />
        <stop offset="55%" stopColor="#fcd34d" />
        <stop offset="100%" stopColor="#f59e0b" />
      </radialGradient>
      <radialGradient id={`${uid}-sunhalo`}>
        <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.55" />
        <stop offset="45%" stopColor="#fbbf24" stopOpacity="0.18" />
        <stop offset="100%" stopColor="#fbbf24" stopOpacity="0" />
      </radialGradient>
      <radialGradient id={`${uid}-moonhalo`}>
        <stop offset="0%" stopColor="#f5f1ea" stopOpacity="0.55" />
        <stop offset="40%" stopColor="#dbe4ff" stopOpacity="0.18" />
        <stop offset="100%" stopColor="#dbe4ff" stopOpacity="0" />
      </radialGradient>
      <radialGradient id={`${uid}-moonlit`} cx="45%" cy="40%" r="70%">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="70%" stopColor="#f5f1ea" />
        <stop offset="100%" stopColor="#d9d4c7" />
      </radialGradient>
      <filter id={`${uid}-moonblur`} x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur in="SourceGraphic" stdDeviation="0.35" />
      </filter>
    </defs>
  );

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
          <p className="text-xs font-semibold text-white/65 uppercase tracking-wide mb-2">Nascer e Pôr do Sol</p>
          <div className="relative mx-auto max-w-[280px]">
            <svg viewBox="0 0 200 104" className="w-full h-auto overflow-visible" aria-hidden="true">
              {defs}
              <path
                d={`M 20 ${ARC_Y} A 80 80 0 0 1 180 ${ARC_Y}`}
                fill="none"
                stroke="currentColor" strokeOpacity="0.15"
                strokeWidth="1.5"
                strokeDasharray="4 4"
              />
              {isDay && <SunGlyph x={pos.x} y={pos.y} uid={uid} animate={!reduced} />}
            </svg>
          </div>
          <div className="flex justify-between text-sm mt-1">
            <span>{sunrise.slice(11, 16)}</span>
            <span>{sunset.slice(11, 16)}</span>
          </div>
          {astroFailed && <p className="text-xs text-white/65 mt-2">Horários da Lua indisponíveis no momento.</p>}
        </div>
      </div>
    );
  }

  const night = !sky.isDay;
  const { moon, main } = sky;
  const southern = lat < 0;
  const pos = main.progress != null ? arcPoint(main.progress) : null;

  let caption: string;
  if (!night) {
    caption = main.set ? `se põe em ${fmtDuration(main.set.ms - nowMs)}` : "Sol no céu";
  } else if (pos) {
    caption = main.set ? `Lua no céu · se põe em ${fmtDuration(main.set.ms - nowMs)}` : "Lua no céu";
  } else {
    caption = main.rise ? `a Lua nasce em ${fmtDuration(main.rise.ms - nowMs)}` : "Lua abaixo do horizonte";
  }

  return (
    <div className="px-5 mt-5">
      <div className="glass rounded-3xl p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <p className="text-xs font-semibold text-white/65 uppercase tracking-wide">
              {night ? "Nascer da Lua" : "Nascer e Pôr do Sol"}
            </p>
            <InfoButton title={night ? "Nascer da Lua" : "Nascer e Pôr do Sol"}>
              <p>
                De dia o arco mostra o Sol de hoje; depois que ele se põe, mostra a Lua daquele período,
                desenhada na fase real como é vista do Brasil — quanto mais cheia, mais ela brilha.
              </p>
              <p>
                A Lua não nasce sempre logo depois do pôr do Sol: isso só acontece na Lua cheia. A cada
                dia ela nasce cerca de 50 minutos mais tarde; perto da Lua nova, nasce e se põe junto com
                o Sol.
              </p>
              <p>
                Horários calculados pela astronomia (Astronomy Engine), conferidos com o Observatório
                Naval dos EUA, no fuso da cidade.
              </p>
            </InfoButton>
          </div>
          <p className="text-xs text-white/65 text-right">
            {moon.name} · {Math.round(moon.illumination * 100)}%
          </p>
        </div>

        <div className="relative mx-auto max-w-[280px] mt-2">
          <svg viewBox="0 0 200 104" className="w-full h-auto overflow-visible" aria-hidden="true">
            {defs}
            {night &&
              STARS.map(([sx, sy, o], i) => (
                <circle key={i} cx={sx} cy={sy} r={i % 3 === 0 ? 0.9 : 0.6} fill="currentColor" opacity={o}>
                  {!reduced && (
                    <animate
                      attributeName="opacity"
                      values={`${o};${o * 0.3};${o}`}
                      dur={`${3 + (i % 4)}s`}
                      begin={`${i * 0.4}s`}
                      repeatCount="indefinite"
                    />
                  )}
                </circle>
              ))}
            <path
              d={`M 20 ${ARC_Y} A 80 80 0 0 1 180 ${ARC_Y}`}
              fill="none"
              stroke={night ? "rgba(214,226,255,0.22)" : "rgba(251,191,36,0.28)"}
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />
            <line x1="8" y1={ARC_Y} x2="192" y2={ARC_Y} stroke="currentColor" strokeOpacity="0.10" strokeWidth="1" />
            <circle cx="20" cy={ARC_Y} r="2.5" fill="currentColor" fillOpacity="0.45" />
            <circle cx="180" cy={ARC_Y} r="2.5" fill="currentColor" fillOpacity="0.45" />

            {!night && pos && <SunGlyph x={pos.x} y={pos.y} uid={uid} animate={!reduced} />}
            {night && (
              <MoonGlyph
                x={pos ? pos.x : 20}
                y={pos ? pos.y : ARC_Y - 12}
                r={10}
                phaseAngle={moon.phaseAngle}
                illumination={moon.illumination}
                southern={southern}
                uid={uid}
                dim={!pos}
                animate={!reduced}
              />
            )}
          </svg>
        </div>

        {/* Ciclo do arco: nascer à esquerda, pôr à direita */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2 mt-1 mx-auto max-w-[300px]">
          <TimeCell verbPast="nasceu" verbFuture="nasce" t={main.rise} align="left" />
          <p className="text-xs text-white/65 text-center pb-0.5">{caption}</p>
          <TimeCell verbPast="se pôs" verbFuture="se põe" t={main.set} align="right" />
        </div>

        <div className="mt-3 border-t border-white/8 divide-y divide-white/[0.06]">
          {sky.rows.map((r) => (
            <CycleRow key={r.title} title={r.title} body={r.body} cycle={r.cycle} />
          ))}
        </div>
      </div>
    </div>
  );
}
