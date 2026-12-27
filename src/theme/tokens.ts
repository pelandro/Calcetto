/**
 * Terzo Tempo, design system.
 * Notte sul sintetico: fondo petrolio, linee di gesso, un solo accento, il giallo fluo dei fratini.
 */
const dark = {
  bg: '#0B1E20',
  surface: '#112A2C',
  raised: '#1B3B3D',
  /** linea di gesso: divisori e bordi */
  chalk: 'rgba(229, 240, 220, 0.13)',
  chalkStrong: 'rgba(229, 240, 220, 0.42)',
  text: '#F2F5E9',
  dim: '#AABFB6',
  faint: '#84A097',
  /** riempimento d'azione + testo sopra */
  accent: '#DDF247',
  onAccent: '#16240A',
  /** accento usato come testo o tratto sul fondo */
  accentInk: '#DDF247',
  warm: '#FF9366',
  danger: '#FF8074',
  dangerFill: '#A63228',
  scrim: 'rgba(4, 14, 15, 0.72)',
  teamA: '#F2F5E9',
  onTeamA: '#0B1E20',
  teamB: '#0A1416',
  onTeamB: '#F2F5E9',
};

export type Colors = { [K in keyof typeof dark]: string };

/** Di giorno: stesso campo, luce diversa. */
const light: Colors = {
  bg: '#E8EFE6',
  surface: '#FAFCF7',
  raised: '#D9E4D8',
  chalk: 'rgba(14, 46, 46, 0.14)',
  chalkStrong: 'rgba(14, 46, 46, 0.5)',
  text: '#0E2628',
  dim: '#42605B',
  faint: '#57726C',
  accent: '#D5EC3A',
  onAccent: '#16240A',
  accentInk: '#3F6600',
  warm: '#B4430F',
  danger: '#B3261A',
  dangerFill: '#B3261A',
  scrim: 'rgba(14, 38, 40, 0.5)',
  teamA: '#FFFFFF',
  onTeamA: '#0E2628',
  teamB: '#0E2628',
  onTeamB: '#F2F5E9',
};

export const palettes = { dark, light };

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 20, xxl: 28, xxxl: 40 } as const;
/** Raggi diversi per ruoli diversi: controlli, superfici. Biglietti e carte usano la lunetta. */
export const radius = { control: 12, surface: 18 } as const;

export const font = {
  display: 'BigShoulders800',
  displayBold: 'BigShoulders700',
  regular: 'Instrument400',
  medium: 'Instrument500',
  semibold: 'Instrument600',
} as const;

export const type = {
  hero: { fontFamily: font.display, fontSize: 52, lineHeight: 54 },
  title: { fontFamily: font.display, fontSize: 38, lineHeight: 42 },
  heading: { fontFamily: font.display, fontSize: 25, lineHeight: 30 },
  label: { fontFamily: font.displayBold, fontSize: 20, lineHeight: 24 },
  body: { fontFamily: font.regular, fontSize: 16, lineHeight: 23 },
  strong: { fontFamily: font.semibold, fontSize: 16, lineHeight: 22 },
  small: { fontFamily: font.regular, fontSize: 14, lineHeight: 20 },
  smallStrong: { fontFamily: font.semibold, fontSize: 14, lineHeight: 20 },
  tiny: { fontFamily: font.medium, fontSize: 12, lineHeight: 16 },
} as const;

/** Colore di un voto: arancio sotto la sufficienza, gesso nel mezzo, fluo in alto. */
export function voteColor(v: number, c: Colors): string {
  if (v < 6) return c.warm;
  if (v < 7) return c.text;
  return c.accentInk;
}
