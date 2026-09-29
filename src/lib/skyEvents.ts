// Horários de nascer/pôr do Sol e da Lua, posição no céu e fase da Lua —
// para o card "Nascer e Pôr do Sol" / "Nascer da Lua".
//
// Uma fonte só para os quatro eventos: a biblioteca Astronomy Engine
// (MIT), conferida neste projeto contra o Observatório Naval dos EUA
// (USNO) em 29/09/2026 para Salvador, Porto Alegre e Manaus — diferença
// de até 1 minuto nos horários do Sol e da Lua.
//
// O nascer do sol do Open-Meteo é usado só para descobrir o FUSO da
// cidade: ele vem no horário local ("2026-09-29T05:18", sem fuso) e,
// comparando com o instante real calculado aqui, sabemos o fuso — assim
// os horários aparecem certos mesmo para uma cidade em outro fuso que o
// do celular.
//
// O card mostra três "ciclos" (cada um = um nascer e o pôr seguinte),
// cada um uma única vez:
//   De dia:  Sol de hoje (no arco) · Lua · Sol do próximo dia
//   À noite: Lua do período (no arco) · Sol · Lua do próximo dia

import type * as AstronomyNS from "astronomy-engine";

type Astro = typeof AstronomyNS;

export interface SkyTime {
  ms: number; // instante real (epoch ms)
  label: string; // "05:18"
  day: string; // "hoje" | "amanhã" | "ontem" | "01/10"
  past: boolean;
}

export interface Cycle {
  rise: SkyTime | null;
  set: SkyTime | null;
}

export interface SkyState {
  offsetMin: number; // fuso da cidade em minutos (Brasília = -180)
  isDay: boolean;
  // Ciclo mostrado no arco: o Sol de hoje (de dia) ou a Lua do período (à
  // noite) — e a posição do astro nele (null = ainda não nasceu).
  main: Cycle & { progress: number | null };
  // As duas linhas de baixo, na ordem pedida.
  rows: { title: string; body: "sun" | "moon"; cycle: Cycle }[];
  moon: {
    phaseAngle: number; // 0 = nova, 90 = quarto crescente, 180 = cheia, 270 = quarto minguante
    illumination: number; // 0..1
    name: string;
    up: boolean;
  };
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

  // Todos os nasceres (dir=+1) ou pores (dir=-1) de um astro entre `from`
  // e `to`, em ordem.
  function collect(body: AstronomyNS.Body, dir: 1 | -1, from: number, to: number): number[] {
    const out: number[] = [];
    let t = from;
    for (let guard = 0; guard < 12 && t < to; guard++) {
      const r = A.SearchRiseSet(body, obs, dir, new Date(t), (to - t) / DAY_MS);
      if (!r) break;
      const ms = r.date.getTime();
      if (ms > to) break;
      out.push(ms);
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
  const to = nowMs + 3.2 * DAY_MS;
  const ev = {
    sunrise: collect(A.Body.Sun, 1, from, to),
    sunset: collect(A.Body.Sun, -1, from, to),
    moonrise: collect(A.Body.Moon, 1, from, to),
    moonset: collect(A.Body.Moon, -1, from, to),
  };
  const last = (list: number[], before: number) => [...list].reverse().find((t) => t <= before) ?? null;
  const next = (list: number[], after: number) => list.find((t) => t > after) ?? null;

  const t = (ms: number | null): SkyTime | null =>
    ms == null ? null : { ms, label: formatAt(ms, offsetMin), day: dayLabel(ms, offsetMin, nowMs), past: ms <= nowMs };

  // Um ciclo: o nascer e o pôr logo depois dele.
  const cycleFromRise = (riseList: number[], setList: number[], riseMs: number | null): Cycle => ({
    rise: t(riseMs),
    set: t(riseMs != null ? next(setList, riseMs) : null),
  });
  // O ciclo "atual" de um astro: se está no céu, o do último nascer; se
  // não, o do próximo nascer.
  function currentCycle(riseList: number[], setList: number[]) {
    const lr = last(riseList, nowMs);
    const ls = last(setList, nowMs);
    const up = lr != null && (ls == null || lr > ls);
    return { up, cycle: cycleFromRise(riseList, setList, up ? lr : next(riseList, nowMs)) };
  }
  // O ciclo seguinte a um ciclo (o próximo nascer depois do pôr dele).
  function followingCycle(riseList: number[], setList: number[], c: Cycle): Cycle {
    const after = c.set?.ms ?? c.rise?.ms ?? nowMs;
    return cycleFromRise(riseList, setList, next(riseList, after));
  }

  const sun = currentCycle(ev.sunrise, ev.sunset);
  const moon = currentCycle(ev.moonrise, ev.moonset);
  const isDay = sun.up;

  const progressOf = (c: Cycle, up: boolean) =>
    up && c.rise && c.set ? Math.min(1, Math.max(0, (nowMs - c.rise.ms) / (c.set.ms - c.rise.ms))) : null;

  let main: SkyState["main"];
  let rows: SkyState["rows"];
  if (isDay) {
    main = { ...sun.cycle, progress: progressOf(sun.cycle, true) };
    rows = [
      { title: "Lua", body: "moon", cycle: moon.cycle },
      { title: "Sol · próximo dia", body: "sun", cycle: followingCycle(ev.sunrise, ev.sunset, sun.cycle) },
    ];
  } else {
    main = { ...moon.cycle, progress: progressOf(moon.cycle, moon.up) };
    rows = [
      { title: "Sol", body: "sun", cycle: sun.cycle },
      { title: "Lua · próximo dia", body: "moon", cycle: followingCycle(ev.moonrise, ev.moonset, moon.cycle) },
    ];
  }

  const phaseAngle = A.MoonPhase(new Date(nowMs));
  const illumination = A.Illumination(A.Body.Moon, new Date(nowMs)).phase_fraction;

  return {
    offsetMin,
    isDay,
    main,
    rows,
    moon: { phaseAngle, illumination, name: moonPhaseName(phaseAngle), up: moon.up },
  };
}
