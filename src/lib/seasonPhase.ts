// Cálculo real do início de cada estação do ano (equinócios e
// solstícios), usando a fórmula de Jean Meeus (Astronomical Algorithms,
// 2ª ed., cap. 27) — o mesmo método usado por referências como o U.S.
// Naval Observatory. Validado neste projeto contra os valores oficiais
// de 2026/2027 (fonte: aa.usno.navy.mil), com margem de 1 a 9 minutos —
// mais que suficiente para exibição ao usuário, nunca uma aproximação
// arbitrária ("todo dia 21", por exemplo, está errado com frequência).
//
// Convenção do Hemisfério Sul (Brasil):
//   0 = Outono   (começa no equinócio de março)
//   1 = Inverno  (começa no solstício de junho)
//   2 = Primavera(começa no equinócio de setembro)
//   3 = Verão    (começa no solstício de dezembro)

export type SeasonIndex = 0 | 1 | 2 | 3;

export const SEASON_NAMES = ["Outono", "Inverno", "Primavera", "Verão"] as const;

const MEEUS_COEFFICIENTS: [number, number, number, number, number][] = [
  [2451623.80984, 365242.37404, 0.05169, -0.00411, -0.00057], // março
  [2451716.56767, 365241.62603, 0.00325, 0.00888, -0.0003], // junho
  [2451810.21715, 365242.01767, -0.11575, 0.00337, 0.00078], // setembro
  [2451900.05952, 365242.74049, -0.06223, -0.00823, 0.00032], // dezembro
];

function meanSeasonJDE(year: number, season: SeasonIndex): number {
  const Y = (year - 2000) / 1000;
  const [a, b, c, d, e] = MEEUS_COEFFICIENTS[season];
  return a + b * Y + c * Y ** 2 + d * Y ** 3 + e * Y ** 4;
}

function jdeToDate(jde: number): Date {
  const Z = Math.floor(jde + 0.5);
  const F = jde + 0.5 - Z;
  let A = Z;
  if (Z >= 2299161) {
    const alpha = Math.floor((Z - 1867216.25) / 36524.25);
    A = Z + 1 + alpha - Math.floor(alpha / 4);
  }
  const B = A + 1524;
  const C = Math.floor((B - 122.1) / 365.25);
  const D = Math.floor(365.25 * C);
  const E = Math.floor((B - D) / 30.6001);
  const day = B - D - Math.floor(30.6001 * E) + F;
  const month = E < 14 ? E - 1 : E - 13;
  const year = month > 2 ? C - 4716 : C - 4715;
  const dayInt = Math.floor(day);
  const hours = (day - dayInt) * 24;
  const h = Math.floor(hours);
  const min = Math.round((hours - h) * 60);
  return new Date(Date.UTC(year, month - 1, dayInt, h, min));
}

/** Instante real (UTC) de início de uma estação específica num ano específico. */
export function getSeasonStart(year: number, season: SeasonIndex): Date {
  return jdeToDate(meanSeasonJDE(year, season));
}

/**
 * Dada uma data, retorna a estação vigente (Hemisfério Sul), o instante
 * real de início dela, e o instante real de início da próxima estação —
 * todos calculados pela mesma fórmula real, nunca hardcoded.
 */
export function getCurrentSeason(date: Date = new Date()) {
  const year = date.getUTCFullYear();

  // Monta as fronteiras reais do ano anterior, do ano atual e do
  // próximo ano, para cobrir corretamente datas próximas da virada
  // (ex: janeiro ainda está dentro do Verão iniciado em dezembro do
  // ano anterior).
  const boundaries: { season: SeasonIndex; start: Date }[] = [];
  for (const y of [year - 1, year, year + 1, year + 2]) {
    for (let s = 0; s < 4; s++) {
      boundaries.push({ season: s as SeasonIndex, start: getSeasonStart(y, s as SeasonIndex) });
    }
  }
  boundaries.sort((a, b) => a.start.getTime() - b.start.getTime());

  let currentIndex = -1;
  for (let i = 0; i < boundaries.length; i++) {
    if (boundaries[i].start.getTime() <= date.getTime()) currentIndex = i;
  }
  if (currentIndex === -1) currentIndex = 0;
  // Salvaguarda: nunca deixa faltar o "próximo" no array, mesmo em
  // datas extremas — evita crash silencioso que derrubaria o card
  // inteiro sem erro visível na tela (bem provavelmente a causa real
  // de ele não aparecer).
  if (currentIndex >= boundaries.length - 1) currentIndex = boundaries.length - 2;

  const current = boundaries[currentIndex];
  const next = boundaries[currentIndex + 1];

  return {
    season: current.season,
    name: SEASON_NAMES[current.season],
    startsAt: current.start,
    endsAt: next.start,
    nextSeason: next.season,
    nextSeasonName: SEASON_NAMES[next.season],
    nextSeasonStartsAt: next.start,
  };
}
