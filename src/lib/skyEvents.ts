// Horários de nascer/pôr do Sol e da Lua, posição da Lua no céu e fase —
// para o card "Nascer e Pôr do Sol" / "Nascer da Lua".
//
// Os cálculos usam a biblioteca Astronomy Engine (MIT), conferida neste
// projeto contra o Observatório Naval dos EUA (USNO) em 29/09/2026 para
// Salvador, Porto Alegre e Manaus: diferença de até 1 minuto nos horários
// do Sol e da Lua e na fração iluminada. (A SunCalc foi testada e
// descartada: errava o nascer da Lua em 7 a 9 minutos.)
//
// Fuso da cidade: o Open-Meteo devolve o nascer do sol no horário LOCAL da
// cidade ("2026-09-29T05:18", sem fuso). Comparando com o instante real
// calculado aqui, descobrimos o fuso da cidade — assim os horários da Lua
// aparecem certos mesmo quando o usuário pesquisa uma cidade em outro fuso
// que o do celular.

import type * as AstronomyNS from "astronomy-engine";

type Astro = typeof AstronomyNS;

export interface SkyEvent {
  ms: number; // instante real (epoch ms)
  label: string; // "05:18"
  day: string; // "hoje" | "amanhã" | "ontem" | "30/09"
}

export interface MoonInfo {
  phaseAngle: number; // 0 = nova, 90 = quarto crescente, 180 = cheia, 270 = quarto minguante
  illumination: number; // 0..1
  name: string;
}

export interface SkyState {
  offsetMin: number; // fuso da cidade em minutos (Brasília = -180)
  isDay: boolean;
  sun: { riseMs: number; setMs: number; progress: number };
  moon: MoonInfo & {
    up: boolean;
    riseMs: number | null; // início da janela mostrada no arco
    setMs: number | null; // fim da janela mostrada no arco
    progress: number | null; // posição no arco (0..1) se estiver acima do horizonte
  };
  next: {
    sunrise: SkyEvent | null;
    sunset: SkyEvent | null;
    moonrise: SkyEvent | null;
    moonset: SkyEvent | null;
  };
}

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

function fmt(ms: number, offsetMin: number, nowMs: number): SkyEvent {
  const local = new Date(ms + offsetMin * 60_000);
  const label = local.toISOString().slice(11, 16);
  const day = local.toISOString().slice(0, 10);
  const today = new Date(nowMs + offsetMin * 60_000).toISOString().slice(0, 10);
  const diff = Math.round((Date.parse(day) - Date.parse(today)) / 86_400_000);
  const dayLabel =
    diff === 0 ? "hoje" : diff === 1 ? "amanhã" : diff === -1 ? "ontem" : `${day.slice(8, 10)}/${day.slice(5, 7)}`;
  return { ms, label, day: dayLabel };
}

export function computeSky(
  A: Astro,
  { lat, lon, sunrise, sunset, nowMs }: { lat: number; lon: number; sunrise: string; sunset: string; nowMs: number },
): SkyState {
  const obs = new A.Observer(lat, lon, 0);
  const find = (body: AstronomyNS.Body, dir: 1 | -1, fromMs: number, days: number) =>
    A.SearchRiseSet(body, obs, dir, new Date(fromMs), days)?.date.getTime() ?? null;

  // Fuso: nascer do sol "de parede" do Open-Meteo x instante calculado. A
  // busca começa perto do instante esperado pelo fuso "de longitude",
  // para achar o nascer do mesmo dia.
  const riseWall = wallClockAsUtcMs(sunrise);
  const setWall = wallClockAsUtcMs(sunset);
  const guessMs = riseWall - Math.round(lon / 15) * 3_600_000;
  const riseCalc = find(A.Body.Sun, 1, guessMs - 8 * 3_600_000, 1);
  const offsetMin =
    riseCalc != null ? Math.round((riseWall - riseCalc) / 60_000 / 15) * 15 : -new Date(nowMs).getTimezoneOffset();

  const riseMs = riseWall - offsetMin * 60_000;
  const setMs = setWall - offsetMin * 60_000;
  const isDay = nowMs >= riseMs && nowMs <= setMs;
  const sunProgress = Math.min(1, Math.max(0, (nowMs - riseMs) / (setMs - riseMs)));

  // Lua: está acima do horizonte se o último nascer foi depois do último pôr.
  const lastRise = find(A.Body.Moon, 1, nowMs, -1.5);
  const lastSet = find(A.Body.Moon, -1, nowMs, -1.5);
  const nextRise = find(A.Body.Moon, 1, nowMs, 2);
  const nextSet = find(A.Body.Moon, -1, nowMs, 2);
  const up = lastRise != null && (lastSet == null || lastRise > lastSet);

  let winRise: number | null;
  let winSet: number | null;
  if (up) {
    winRise = lastRise;
    winSet = nextSet;
  } else {
    winRise = nextRise;
    winSet = nextRise != null ? find(A.Body.Moon, -1, nextRise, 2) : null;
  }
  const moonProgress =
    up && winRise != null && winSet != null
      ? Math.min(1, Math.max(0, (nowMs - winRise) / (winSet - winRise)))
      : null;

  const phaseAngle = A.MoonPhase(new Date(nowMs));
  const illumination = A.Illumination(A.Body.Moon, new Date(nowMs)).phase_fraction;

  const nextSunrise = riseMs > nowMs ? riseMs : find(A.Body.Sun, 1, nowMs, 2);
  const nextSunset = setMs > nowMs ? setMs : find(A.Body.Sun, -1, nowMs, 2);
  const ev = (ms: number | null) => (ms == null ? null : fmt(ms, offsetMin, nowMs));

  return {
    offsetMin,
    isDay,
    sun: { riseMs, setMs, progress: sunProgress },
    moon: {
      phaseAngle,
      illumination,
      name: moonPhaseName(phaseAngle),
      up,
      riseMs: winRise,
      setMs: winSet,
      progress: moonProgress,
    },
    next: {
      sunrise: ev(nextSunrise),
      sunset: ev(nextSunset),
      moonrise: ev(nextRise),
      moonset: ev(nextSet),
    },
  };
}

export function formatAt(ms: number, offsetMin: number): string {
  return new Date(ms + offsetMin * 60_000).toISOString().slice(11, 16);
}
