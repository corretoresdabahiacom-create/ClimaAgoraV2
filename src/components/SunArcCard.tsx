import { useEffect, useState } from "react";
import { Sunrise, Sunset, Moon } from "lucide-react";
import { computeSky, formatAt, type SkyEvent, type SkyState } from "../lib/skyEvents";

// De dia: "Nascer e Pôr do Sol", com o Sol no arco pela posição real do
// dia. Depois do pôr do sol (e antes do nascer): "Nascer da Lua", com a
// Lua no arco entre o nascer e o pôr dela, desenhada na fase real
// (crescente, cheia, minguante, nova) como é vista do Hemisfério Sul.
// Embaixo, sempre, os próximos horários previstos de nascer e pôr do Sol e
// da Lua. Cálculos em src/lib/skyEvents.ts (Astronomy Engine, conferido
// com o USNO). A biblioteca é carregada só quando o card aparece.

type AstroModule = typeof import("astronomy-engine");

// Arco: semicírculo de (20,90) a (180,90), raio 80.
function arcPoint(progress: number) {
  const angle = Math.PI - progress * Math.PI;
  return { x: 100 + 80 * Math.cos(angle), y: 90 - 80 * Math.sin(angle) };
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
  // Desenho base: parte iluminada à direita (crescente no Hemisfério
  // Norte). Espelha para minguante e, de novo, para o Hemisfério Sul.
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
      {lit && (
        <path d={lit} fill="#f5f1ea" transform={mirror ? `translate(${2 * x} 0) scale(-1 1)` : undefined} />
      )}
    </g>
  );
}

function EventRow({
  icon,
  label,
  ev,
}: {
  icon: React.ReactNode;
  label: string;
  ev: SkyEvent | null;
}) {
  return (
    <div className="flex items-center gap-2 min-w-0">
      <span className="shrink-0">{icon}</span>
      <div className="min-w-0">
        <p className="text-[10px] text-white/45 leading-tight">{label}</p>
        <p className="text-[13px] font-semibold tabular-nums leading-tight">
          {ev ? ev.label : "—"}
          {ev && <span className="text-[10.5px] font-normal text-white/45"> {ev.day}</span>}
        </p>
      </div>
    </div>
  );
}

function fmtWall(iso: string): string {
  // Horário local da cidade, direto da string do Open-Meteo (sem fuso).
  return iso.slice(11, 16);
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
      sky = computeSky(astro, { lat, lon, sunrise, sunset, nowMs });
    } catch {
      sky = null;
    }
  }

  // Sem a biblioteca (ainda carregando ou falhou): comportamento antigo,
  // só o Sol, com o horário do celular.
  const riseMs = sky?.sun.riseMs ?? new Date(sunrise).getTime();
  const setMs = sky?.sun.setMs ?? new Date(sunset).getTime();
  const isDay = sky ? sky.isDay : nowMs >= riseMs && nowMs <= setMs;
  const night = !isDay && !!sky;
  const southern = lat < 0;

  const sunPos = arcPoint(Math.min(1, Math.max(0, (nowMs - riseMs) / (setMs - riseMs))));
  const moon = sky?.moon;
  const moonPos = moon?.up && moon.progress != null ? arcPoint(moon.progress) : null;

  return (
    <div className="px-5 mt-5">
      <div className="glass rounded-3xl p-4">
        <div className="flex items-center justify-between gap-2 mb-2">
          <p className="text-[11px] font-semibold text-white/50 uppercase tracking-wide">
            {night ? "Nascer da Lua" : "Nascer e Pôr do Sol"}
          </p>
          {night && moon && (
            <p className="text-[10.5px] text-white/55 text-right">
              {moon.name} · {Math.round(moon.illumination * 100)}% iluminada
            </p>
          )}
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

          {!night && isDay && (
            <circle cx={sunPos.x} cy={sunPos.y} r="7" fill="#fbbf24">
              <animate attributeName="opacity" values="0.85;1;0.85" dur="3s" repeatCount="indefinite" />
            </circle>
          )}

          {night && moon && (
            <>
              {moonPos ? (
                <MoonGlyph
                  x={moonPos.x}
                  y={moonPos.y}
                  r={8}
                  phaseAngle={moon.phaseAngle}
                  illumination={moon.illumination}
                  southern={southern}
                />
              ) : (
                // Ainda não nasceu: aparece apagada no ponto de nascer.
                <MoonGlyph
                  x={20}
                  y={78}
                  r={8}
                  phaseAngle={moon.phaseAngle}
                  illumination={moon.illumination}
                  southern={southern}
                  dim
                />
              )}
            </>
          )}
        </svg>

        <div className="flex justify-between text-sm -mt-2">
          {night && sky && moon ? (
            <>
              <div className="flex items-center gap-1.5">
                <Moon className="w-4 h-4 text-slate-100" />
                <span>{moon.riseMs != null ? formatAt(moon.riseMs, sky.offsetMin) : "—"}</span>
              </div>
              <span className="text-[10.5px] text-white/45 self-center">
                {moon.up ? "Lua no céu agora" : "A Lua ainda não nasceu"}
              </span>
              <div className="flex items-center gap-1.5">
                <span>{moon.setMs != null ? formatAt(moon.setMs, sky.offsetMin) : "—"}</span>
                <Moon className="w-4 h-4 text-slate-400" />
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-1.5">
                <Sunrise className="w-4 h-4 text-amber-300" />
                <span>{fmtWall(sunrise)}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Sunset className="w-4 h-4 text-orange-300" />
                <span>{fmtWall(sunset)}</span>
              </div>
            </>
          )}
        </div>

        {sky && (
          <div className="mt-3 pt-3 border-t border-white/8">
            <p className="text-[10px] font-semibold text-white/45 uppercase tracking-wide mb-2">Próximos horários</p>
            <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
              <EventRow
                icon={<Sunrise className="w-4 h-4 text-amber-300" />}
                label="Nascer do Sol"
                ev={sky.next.sunrise}
              />
              <EventRow
                icon={<Sunset className="w-4 h-4 text-orange-300" />}
                label="Pôr do Sol"
                ev={sky.next.sunset}
              />
              <EventRow
                icon={<Moon className="w-4 h-4 text-slate-100" />}
                label="Nascer da Lua"
                ev={sky.next.moonrise}
              />
              <EventRow
                icon={<Moon className="w-4 h-4 text-slate-400" />}
                label="Pôr da Lua"
                ev={sky.next.moonset}
              />
            </div>
          </div>
        )}
        {astroFailed && (
          <p className="text-[10px] text-white/40 mt-2">Horários da Lua indisponíveis no momento.</p>
        )}
      </div>
    </div>
  );
}
