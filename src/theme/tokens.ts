/**
 * Ognissanti FC, design system.
 * Superfici chiare e ariose, angoli ampi, numeri grandi e leggeri. Il blu del sintetico guida azioni e dati,
 * il lime dei fratini segna gli stati. Il carattere da maglia vive solo sulle carte.
 */
const dark = {
  bg: '#0C0E11',
  surface: '#171A1F',
  raised: '#262B32',
  /** binario vuoto di un controllo da trascinare */
  track: '#3A414B',
  /** scelta segmentata: fondo e cursore */
  well: '#1B1F25',
  thumb: '#353C46',
  /** divisori e bordi */
  chalk: 'rgba(235, 240, 250, 0.10)',
  chalkStrong: 'rgba(235, 240, 250, 0.36)',
  text: '#F4F6F8',
  dim: '#A7AFBA',
  faint: '#8B94A1',
  /** azione principale */
  primary: '#3A62F2',
  onPrimary: '#FFFFFF',
  /** stato attivo, in evidenza */
  accent: '#D3F545',
  onAccent: '#171C08',
  /** blu usato come testo o tratto sul fondo */
  accentInk: '#8DA8FF',
  warm: '#FF9B73',
  danger: '#FF8A80',
  dangerFill: '#B3322A',
  scrim: 'rgba(4, 6, 10, 0.7)',
  teamA: '#F4F6F8',
  onTeamA: '#0C0E11',
  teamB: '#0C0E11',
  onTeamB: '#F4F6F8',
};

export type Colors = { [K in keyof typeof dark]: string };

const light: Colors = {
  bg: '#F2F3F5',
  surface: '#FFFFFF',
  raised: '#E4E8EE',
  track: '#C9CFD8',
  well: '#E0E4EA',
  thumb: '#FFFFFF',
  chalk: 'rgba(20, 28, 45, 0.09)',
  chalkStrong: 'rgba(20, 28, 45, 0.36)',
  text: '#12151B',
  dim: '#59616D',
  faint: '#5B636F',
  primary: '#2350EB',
  onPrimary: '#FFFFFF',
  accent: '#CDF23A',
  onAccent: '#171C08',
  accentInk: '#2350EB',
  warm: '#AB3A0A',
  danger: '#B3261A',
  dangerFill: '#B3261A',
  scrim: 'rgba(18, 21, 27, 0.45)',
  teamA: '#FFFFFF',
  onTeamA: '#12151B',
  teamB: '#12151B',
  onTeamB: '#F4F6F8',
};

export const palettes = { dark, light };

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 20, xxl: 28, xxxl: 40 } as const;
/** Pillole per le azioni, angoli ampi per le superfici. Solo le carte hanno gli angoli a lunetta. */
export const radius = { control: 16, surface: 26, pill: 999 } as const;

export const font = {
  /** numeri e titoli dell'interfaccia */
  display: 'Figtree500',
  regular: 'Figtree400',
  medium: 'Figtree500',
  semibold: 'Figtree600',
  /** solo sulle carte, come i numeri stampati sulle maglie */
  jersey: 'BigShoulders800',
  jerseyBold: 'BigShoulders700',
} as const;

export const type = {
  hero: { fontFamily: font.display, fontSize: 46, lineHeight: 50, letterSpacing: -1.4 },
  title: { fontFamily: font.display, fontSize: 32, lineHeight: 38, letterSpacing: -0.8 },
  heading: { fontFamily: font.display, fontSize: 21, lineHeight: 27, letterSpacing: -0.3 },
  label: { fontFamily: font.semibold, fontSize: 17, lineHeight: 22, letterSpacing: -0.2 },
  body: { fontFamily: font.regular, fontSize: 16, lineHeight: 23 },
  strong: { fontFamily: font.semibold, fontSize: 16, lineHeight: 22, letterSpacing: -0.1 },
  small: { fontFamily: font.regular, fontSize: 14, lineHeight: 20 },
  smallStrong: { fontFamily: font.semibold, fontSize: 14, lineHeight: 20 },
  tiny: { fontFamily: font.medium, fontSize: 12, lineHeight: 16 },
} as const;

/** Colore di un voto: arancio sotto la sufficienza, neutro nel mezzo, blu in alto. */
export function voteColor(v: number, c: Colors): string {
  if (v < 6) return c.warm;
  if (v < 7) return c.text;
  return c.accentInk;
}
