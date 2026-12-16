// Stable IDs let SQLite keep existing votes when a factory sound is updated.
const factoryPresets = [
  {
    name: 'Feral Vox', category: 'Бас',
    params: { table: 1, octave: 2, position: 72, tune: 0, cut: 1870, q: 5.2,
      attack: 6, decay: 145, sustain: 91, release: 86, rate: 3.8, depth: 93, mix: 4 }
  },
  {
    name: 'Velvet 808', category: 'Бас',
    params: { table: 5, octave: 2, position: 84, tune: 0, cut: 460, q: 1.4,
      attack: 5, decay: 860, sustain: 31, release: 310, rate: 0.6, depth: 6, mix: 0 }
  },
  {
    name: 'Acid Chrome', category: 'Бас',
    params: { table: 2, octave: 2, position: 93, tune: 0, cut: 870, q: 9.2,
      attack: 7, decay: 170, sustain: 58, release: 76, rate: 5.3, depth: 88, mix: 13 }
  },
  {
    name: 'Pixel Rush', category: 'Лид',
    params: { table: 3, octave: 4, position: 76, tune: 4, cut: 4800, q: 2.8,
      attack: 5, decay: 95, sustain: 42, release: 72, rate: 7.1, depth: 34, mix: 19 }
  },
  {
    name: 'Ice Drip', category: 'Лид',
    params: { table: 6, octave: 4, position: 89, tune: 0, cut: 7400, q: 1.9,
      attack: 8, decay: 470, sustain: 9, release: 710, rate: 1.3, depth: 23, mix: 37 }
  },
  {
    name: 'Night Bus', category: 'Пэд',
    params: { table: 9, octave: 3, position: 61, tune: -3, cut: 1300, q: 3.7,
      attack: 420, decay: 910, sustain: 75, release: 1870, rate: 0.3, depth: 63, mix: 35 }
  },
  {
    name: 'Afterglow', category: 'Пэд',
    params: { table: 4, octave: 3, position: 68, tune: 0, cut: 1950, q: 2.1,
      attack: 230, decay: 740, sustain: 80, release: 1240, rate: 0.8, depth: 37, mix: 41 }
  },
  {
    name: 'Scrap Yard', category: 'Эффект',
    params: { table: 10, octave: 2, position: 96, tune: -12, cut: 2350, q: 7.6,
      attack: 9, decay: 310, sustain: 24, release: 560, rate: 11.6, depth: 85, mix: 31 }
  },
  {
    name: 'Jawbreaker', category: 'Бас',
    params: { table: 11, octave: 2, position: 58, tune: 0, cut: 3650, q: 3.2,
      attack: 6, decay: 135, sustain: 94, release: 65, rate: 3.6, depth: 86,
      drive: 78, vowel: 94, mix: 0 }
  },
  {
    name: 'Razor Wire', category: 'Бас',
    params: { table: 11, octave: 2, position: 85, tune: 0, cut: 5600, q: 4.1,
      attack: 5, decay: 260, sustain: 68, release: 92, rate: 6.4, depth: 45,
      drive: 92, vowel: 28, mix: 6 }
  },
  {
    name: 'Riot Maw', category: 'Бас',
    params: { table: 11, octave: 2, position: 73, tune: 0, cut: 4900, q: 5.4,
      attack: 5, decay: 155, sustain: 96, release: 58, rate: 4.1, depth: 97,
      drive: 97, vowel: 96, bite: 88, mix: 0 }
  }
]

if (typeof module !== 'undefined') module.exports = factoryPresets
