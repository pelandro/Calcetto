/**
 * Ognissanti FC, design system.
 * Superfici chiare e ariose, angoli ampi. Il blu del sintetico guida azioni e dati, il lime dei fratini segna gli stati.
 * I numeri che contano hanno il carattere delle maglie, dappertutto; il resto e' Figtree.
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
  /** buon risultato: voti alti, MVP, confronto vinto. Il blu resta a cio' che si tocca */
  good: '#6FDDA0',
  warm: '#FF9B73',
  danger: '#FF8A80',
  dangerFill: '#B3322A',
  scrim: 'rgba(4, 6, 10, 0.7)',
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
  good: '#0B6E3F',
  warm: '#AB3A0A',
  danger: '#B3261A',
  dangerFill: '#B3261A',
  scrim: 'rgba(18, 21, 27, 0.45)',
};

export const palettes = { dark, light };

/**
 * I colori delle maglie di Ognissanti FC, uguali nei due temi. Vestono cio' che e' nostro: maglie, carte, campo,
 * immagini da mandare nel gruppo. Pulsanti e collegamenti restano blu, cosi' si riconosce sempre cosa si tocca.
 */
export const club = {
  white: '#FBFAF6',
  black: '#16130F',
  maroon: '#7E1518',
  maroonDeep: '#5C0E11',
  gold: '#CF9440',
  goldLight: '#F2CC85',
  /** gli avversari: un grigio qualunque, non si contendono la scena */
  rival: '#59616D',
} as const;

/** Le sei strisce del Porcobaleno: bandierina e carta di chi ha preso il voto piu' basso. */
export const RAINBOW = ['#E5484D', '#F5903D', '#F5CE3E', '#4CB782', '#4A84F0', '#9A63D8'] as const;

/** Fondo e lettera di chi non ha una foto: ognuno ha sempre lo stesso colore, cosi' in un elenco si riconosce. */
const faces = {
  light: [['#D9E3FF', '#1B3A9E'], ['#D6F0DE', '#0F5A34'], ['#FFE3D3', '#8A3108'], ['#EADFFB', '#55309A'], ['#FFF0BF', '#6A4C00'], ['#FBDCE7', '#8E1F4C'], ['#D3EEF2', '#0E5563'], ['#E6E9D3', '#47520F']],
  dark: [['#24356E', '#D5E0FF'], ['#1D4A32', '#CDF2DA'], ['#5E2F18', '#FFDCC9'], ['#43306B', '#E6DAFF'], ['#524312', '#FBEBB3'], ['#5E2440', '#FFD6E4'], ['#1B474F', '#CDEEF3'], ['#3D4420', '#E8EDC9']],
};
export function faceColors(seed: string, isDark: boolean): readonly [string, string] {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  const list = faces[isDark ? 'dark' : 'light'];
  return list[h % list.length] as [string, string];
}

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 20, xxl: 28, xxxl: 40 } as const;
/** Pillole per le azioni, angoli ampi per le superfici. */
export const radius = { control: 16, surface: 26, pill: 999 } as const;

export const font = {
  /** titoli dell'interfaccia */
  display: 'Figtree500',
  regular: 'Figtree400',
  medium: 'Figtree500',
  semibold: 'Figtree600',
  /** i numeri, come quelli stampati sulle maglie: vedi src/ui/Num.tsx */
  number: 'Saira700',
  numberBold: 'Saira800',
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

/** Colore di un voto: arancio sotto la sufficienza, neutro nel mezzo, verde in alto. */
export function voteColor(v: number, c: Colors): string {
  if (v < 6) return c.warm;
  if (v < 7) return c.text;
  return c.good;
}
