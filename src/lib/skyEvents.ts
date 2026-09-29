// Horários de nascer/pôr do Sol e da Lua, posição da Lua no céu e fase —
// para o card "Nascer e Pôr do Sol" / "Nascer da Lua".
//
// Uma fonte só para os quatro eventos: a biblioteca Astronomy Engine
// (MIT), conferida neste projeto contra o Observatório Naval dos EUA
// (USNO) em 29/09/2026 para Salvador, Porto Alegre e Manaus — diferença
// de até 1 minuto nos horários do Sol e da Lua. (Antes o Sol vinha do
// Open-Meteo e a Lua daqui, e o mesmo pôr do sol podia aparecer com 1
// minuto de diferença em dois lugares do card.)
//
// O nascer do sol do Open-Meteo continua sendo usado só para descobrir o
// FUSO da cidade: ele vem no horário local ("2026-09-29T05:18", sem fuso)
// e, comparando com o instante real calculado aqui, sabemos o fuso — assim
// os horários aparecem certos mesmo para uma cidade em outro fuso que o do
// celular.

import type * as AstronomyNS from "astronomy-engine";

type Astro = typeof AstronomyNS;

export type SkyKind = "sunrise" | "sunset" | "moonrise" | "moonset";

export interface SkyEvent {
  kind: SkyKind;
  ms: number; // instante real (epoch ms)
  label: string; // "05:18"
  day: string; // "hoje" | "amanhã" | "ontem" | "30/09"
  past: boolean;
}

export interface SkyState {
  offsetMin: number; // fuso da cidade em minutos (Brasília = -180)
  isDay: boolean;
  sun: { riseMs: number | null; setMs: number | null; progress: number | null };
  moon: {
    phaseAngle: number; // 0 = nova, 90 = quarto crescente, 180 = cheia, 270 = quarto minguante
    illumination: number; // 0..1
    name: string;
    up: boolean;
    riseMs: number | null; // janela mostrada no arco
    setMs: number | null;
    progress: number | null; // posição no arco (0..1) se estiver acima do horizonte
  };
  // Linha do tempo em ordem: o último evento que já aconteceu + os 4
  // próximos. Cada evento aparece uma única vez.
  timeline: SkyEvent[];
  // Quanto tempo depois (ou antes) do pôr do Sol a Lua nasce "hoje".
  moonriseVsSunsetMin: number | null;
}

const DAY_MS = 86_400_000;

// "2026-09-29T05:18" (hora local da cidade) -> ms como se fosse UTC.
export function wallClockAsUtcMs(iso: string): number {
  const s = iso.length === 16 ? `${iso}:00Z` : /[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`;
  return Date.parse(s);
}

export function moonPhaseName(angle: number): string {
  if (angle < 10 || angle >= 350) return "Lua Nova";
  if (angle < 80) return "Crescente Côncava";
  if (angle < 100) return "Quarto Crescente";
  if (angle < 170) return "Crescente Convexa";
  if (angle < 190) return "Lua Cheia";
  if (angle < 260) return "Minguante Convexa";
  if (angle < 280) return "Quarto Minguante";
  return "Minguante Côncava";
}

export function formatAt(ms: number, offsetMin: number): string {
  return new Date(ms + offsetMin * 60_000).toISOString().slice(11, 16);
}

function dayLabel(ms: number, offsetMin: number, nowMs: number): string {
  const day = new Date(ms + offsetMin * 60_000).toISOString().slice(0, 10);
  const today = new Date(nowMs + offsetMin * 60_000).toISOString().slice(0, 10);
  const diff = Math.round((Date.parse(day) - Date.parse(today)) / DAY_MS);
  return diff === 0 ? "hoje" : diff === 1 ? "amanhã" : diff === -1 ? "ontem" : `${day.slice(8, 10)}/${day.slice(5, 7)}`;
}

export function computeSky(
  A: Astro,
  { lat, lon, sunrise, nowMs }: { lat: number; lon: number; sunrise: string; nowMs: number },
): SkyState {
  const obs = new A.Observer(lat, lon, 0);

  // Todos os eventos de um corpo entre `from` e `to`, em ordem.
  function collect(body: AstronomyNS.Body, dir: 1 | -1, kind: SkyKind, from: number, to: number) {
    const out: { kind: SkyKind; ms: number }[] = [];
    let t = from;
    for (let guard = 0; guard < 10 && t < to; guard++) {
      const r = A.SearchRiseSet(body, obs, dir, new Date(t), (to - t) / DAY_MS);
      if (!r) break;
      const ms = r.date.getTime();
      if (ms > to) break;
      out.push({ kind, ms });
      t = ms + 60_000;
    }
    return out;
  }

  // Fuso: nascer do sol "de parede" do Open-Meteo x instante calculado.
  const riseWall = wallClockAsUtcMs(sunrise);
  const guessMs = riseWall - Math.round(lon / 15) * 3_600_000;
  const riseCalc = A.SearchRiseSet(A.Body.Sun, obs, 1, new Date(guessMs - 8 * 3_600_000), 1)?.date.getTime();
  const offsetMin =
    riseCalc != null ? Math.round((riseWall - riseCalc) / 60_000 / 15) * 15 : -new Date(nowMs).getTimezoneOffset();

  const from = nowMs - 1.3 * DAY_MS;
  const to = nowMs + 1.7 * DAY_MS;
  const all = [
    ...collect(A.Body.Sun, 1, "sunrise", from, to),
    ...collect(A.Body.Sun, -1, "sunset", from, to),
    ...collect(A.Body.Moon, 1, "moonrise", from, to),
    ...collect(A.Body.Moon, -1, "moonset", from, to),
  ].sort((a, b) => a.ms - b.ms);

  const lastOf = (k: SkyKind) => [...all].reverse().find((e) => e.kind === k && e.ms <= nowMs)?.ms ?? null;
  const nextOf = (k: SkyKind, after = nowMs) => all.find((e) => e.kind === k && e.ms > after)?.ms ?? null;

  // Sol: é dia se o último evento do Sol foi um nascer.
  const lastSunrise = lastOf("sunrise");
  const lastSunset = lastOf("sunset");
  const isDay = lastSunrise != null && (lastSunset == null || lastSunrise > lastSunset);
  const sunRiseMs = isDay ? lastSunrise : nextOf("sunrise");
  const sunSetMs = isDay ? nextOf("sunset") : null;
  const sunProgress =
    isDay && sunRiseMs != null && sunSetMs != null ? (nowMs - sunRiseMs) / (sunSetMs - sunRiseMs) : null;

  // Lua: está no céu se o último evento dela foi um nascer.
  const lastMoonrise = lastOf("moonrise");
  const lastMoonset = lastOf("moonset");
  const up = lastMoonrise != null && (lastMoonset == null || lastMoonrise > lastMoonset);
  const winRise = up ? lastMoonrise : nextOf("moonrise");
  const winSet = winRise != null ? nextOf("moonset", winRise) : null;
  const moonProgress =
    up && winRise != null && winSet != null ? Math.min(1, Math.max(0, (nowMs - winRise) / (winSet - winRise))) : null;

  const phaseAngle = A.MoonPhase(new Date(nowMs));
  const illumination = A.Illumination(A.Body.Moon, new Date(nowMs)).phase_fraction;

  // Linha do tempo: o último evento passado + os 4 próximos.
  const past = all.filter((e) => e.ms <= nowMs);
  const future = all.filter((e) => e.ms > nowMs).slice(0, 4);
  const picked = [...past.slice(-1), ...future];
  const timeline: SkyEvent[] = picked.map((e) => ({
    kind: e.kind,
    ms: e.ms,
    label: formatAt(e.ms, offsetMin),
    day: dayLabel(e.ms, offsetMin, nowMs),
    past: e.ms <= nowMs,
  }));

  // Pôr do Sol "de hoje" (o próximo, de dia; o que acabou de acontecer, à
  // noite) e o nascer da Lua mais próximo dele.
  const refSunset = isDay ? nextOf("sunset") : lastSunset;
  let moonriseVsSunsetMin: number | null = null;
  if (refSunset != null) {
    const near = all
      .filter((e) => e.kind === "moonrise" && Math.abs(e.ms - refSunset) <= 12.5 * 3_600_000)
      .sort((a, b) => Math.abs(a.ms - refSunset) - Math.abs(b.ms - refSunset))[0];
    if (near) moonriseVsSunsetMin = Math.round((near.ms - refSunset) / 60_000);
  }

  return {
    offsetMin,
    isDay,
    sun: { riseMs: sunRiseMs, setMs: sunSetMs, progress: sunProgress },
    moon: {
      phaseAngle,
      illumination,
      name: moonPhaseName(phaseAngle),
      up,
      riseMs: winRise,
      setMs: winSet,
      progress: moonProgress,
    },
    timeline,
    moonriseVsSunsetMin,
  };
}
