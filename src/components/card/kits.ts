import type { CardKind } from '@/domain/cards';
import type { Role } from '@/domain/types';

export type Pattern = 'plain' | 'band' | 'hoops' | 'stripes' | 'checks' | 'sash' | 'pins';

export interface Kit {
  base: string;
  /** seconda tinta del disegno, vicina alla prima: il numero deve restare la cosa piu' leggibile */
  alt: string;
  /** scritte e numero */
  ink: string;
  /** bordo del colletto */
  trim: string;
  /** interno del colletto */
  neck: string;
  /** scudetto con l'Overall */
  badge: string;
  badgeInk: string;
  pattern: Pattern;
}

const LIME = '#CDF23A';
const INK = '#12151B';
const white = { badge: '#FFFFFF', badgeInk: INK };
const field = { base: '#1D43CF', alt: '#1637AE', ink: '#FFFFFF', trim: LIME, neck: '#0D2380', ...white };
/** Il portiere si riconosce da lontano, come in campo. */
const keeper = { base: '#F06A1E', alt: '#D9560D', ink: '#1B0E05', trim: '#FFFFFF', neck: '#7A2F05', ...white };

const PATTERN: Partial<Record<CardKind, Pattern>> = { fascia: 'band', cerchi: 'hoops', righe: 'stripes', scacchi: 'checks' };

const SPECIAL: Partial<Record<CardKind, Kit>> = {
  prova: { base: '#4A525E', alt: '#404752', ink: '#FFFFFF', trim: '#C9CFD8', neck: '#23282F', ...white, pattern: 'plain' },
  mvp: { base: LIME, alt: '#BEE22A', ink: '#171C08', trim: '#171C08', neck: '#5E7010', ...white, pattern: 'plain' },
  traguardo: { base: '#FFFFFF', alt: '#DCE4F7', ink: '#1637AE', trim: '#2350EB', neck: '#B4BDCB', badge: '#2350EB', badgeInk: '#FFFFFF', pattern: 'sash' },
  capolista: { base: '#F7A6C1', alt: '#F08FB0', ink: '#3A0A1E', trim: '#FFFFFF', neck: '#9C4867', ...white, pattern: 'plain' },
  stagione: { base: '#161A22', alt: '#2B3038', ink: '#F0CE7E', trim: '#F0CE7E', neck: '#05070A', badge: '#F0CE7E', badgeInk: '#161A22', pattern: 'pins' },
};

/** La maglia di una carta: le speciali valgono per tutti, le altre cambiano fra portieri e giocatori. */
export const kitFor = (kind: CardKind, role: Role): Kit =>
  SPECIAL[kind] ?? { ...(role === 'POR' ? keeper : field), pattern: PATTERN[kind] ?? 'plain' };
