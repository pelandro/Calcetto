import type { CardKind } from '@/domain/cards';
import type { CardStyle, Role } from '@/domain/types';
import { club } from '@/theme/tokens';

export type Pattern = 'plain' | 'band' | 'hoops' | 'stripes' | 'checks' | 'sash' | 'pins' | 'pig';

export interface Kit {
  base: string;
  /** seconda tinta del disegno, vicina alla prima: i dati devono restare la cosa piu' leggibile */
  alt: string;
  /** scritte */
  ink: string;
  /** riga di sbieco fra immagine e dati */
  trim: string;
  /** gagliardetto con l'Overall */
  badge: string;
  badgeInk: string;
  /** al posto della riga di sbieco, l'arcobaleno */
  rainbow?: boolean;
  pattern: Pattern;
  /** Stile Ognissanti: quanto salgono le foglie d'oro dietro ai dati (0 = nessuna) e quanto si vedono. Sull'immagine mai. */
  leaves?: { step: 0 | 1 | 2 | 3; opacity: number };
}

const white = { badge: '#FFFFFF', badgeInk: club.maroonDeep };
/** Lo stile classico: la maglia a tinta unita, granata con il filo d'oro. */
const field = { base: club.maroon, alt: '#671014', ink: '#FFFFFF', trim: club.gold, ...white };
/** Il portiere e' in nero, come in campo. */
const keeper = { base: '#1B1714', alt: '#2D2620', ink: '#FFFFFF', trim: club.gold, ...white };

const PATTERN: Partial<Record<CardKind, Pattern>> = { fascia: 'band', cerchi: 'hoops', righe: 'stripes', scacchi: 'checks' };

/** Chi ha preso il voto piu' basso: rosa maialino, uguale nei due stili. */
const PIG: Kit = { base: '#FFDDE6', alt: '#FFC9D7', ink: '#5A1230', trim: '#FFFFFF', badge: '#F57FA3', badgeInk: '#3A0A1E', pattern: 'pig', rainbow: true };

const SPECIAL: Partial<Record<CardKind, Kit>> = {
  prova: { base: '#5D5450', alt: '#534B47', ink: '#FFFFFF', trim: '#D6CDC7', ...white, pattern: 'plain' },
  mvp: { base: '#EBBB66', alt: '#E2AD50', ink: '#2A0B07', trim: club.maroon, badge: club.maroon, badgeInk: '#FFFFFF', pattern: 'plain' },
  traguardo: { base: '#FFFFFF', alt: '#F2DEDA', ink: club.maroonDeep, trim: club.gold, badge: club.maroon, badgeInk: '#FFFFFF', pattern: 'sash' },
  capolista: { base: '#F7A6C1', alt: '#F08FB0', ink: '#3A0A1E', trim: '#FFFFFF', ...white, pattern: 'plain' },
  porcobaleno: PIG,
  stagione: { base: club.black, alt: '#3A2E1C', ink: club.goldLight, trim: club.goldLight, badge: club.goldLight, badgeInk: club.black, pattern: 'pins' },
};

// ---------------------------------------------------------------- stile Ognissanti: la maglia vera, bianca; nera in porta

const crest = { badge: club.maroon, badgeInk: club.goldLight };
const home = { base: club.white, alt: '#EFE5D1', ink: club.maroonDeep, trim: club.maroon, ...crest, shown: 0.24 };
const away = { base: club.black, alt: '#2F271C', ink: club.goldLight, trim: club.gold, ...crest, shown: 0.36 };
const GROWTH: Partial<Record<CardKind, [Pattern, 0 | 1 | 2 | 3]>> = { fascia: ['pins', 0], cerchi: ['pins', 1], righe: ['pins', 2], scacchi: ['pins', 3] };

const CLUB: Partial<Record<CardKind, Kit>> = {
  prova: { base: '#E4DED2', alt: '#D8D0C0', ink: '#4A3B33', trim: '#A8987F', badge: '#A8987F', badgeInk: '#1E1712', pattern: 'plain', leaves: { step: 0, opacity: 0 } },
  mvp: { base: '#E3AE55', alt: '#DAA349', ink: '#3F0A0C', trim: club.maroon, ...crest, pattern: 'pins', leaves: { step: 3, opacity: 0.4 } },
  traguardo: { base: club.white, alt: '#F0D9D0', ink: club.maroonDeep, trim: club.gold, ...crest, pattern: 'sash', leaves: { step: 0, opacity: 0 } },
  capolista: { base: '#F7A6C1', alt: '#F39DBA', ink: '#3A0A1E', trim: club.maroon, ...crest, pattern: 'pins', leaves: { step: 2, opacity: 0.35 } },
  porcobaleno: PIG,
  stagione: { base: club.maroon, alt: '#8F2A2B', ink: '#FFFFFF', trim: club.gold, badge: club.white, badgeInk: club.maroonDeep, pattern: 'pins', leaves: { step: 3, opacity: 0.38 } },
};

function clubKit(kind: CardKind, role: Role): Kit {
  const { shown, ...shirt } = role === 'POR' ? away : home;
  const [pattern, step] = GROWTH[kind] ?? ['plain', 0];
  return CLUB[kind] ?? { ...shirt, pattern, leaves: { step, opacity: shown } };
}

/** La maglia di una carta: le speciali valgono per tutti, le altre cambiano fra portieri e giocatori. */
export const kitFor = (kind: CardKind, role: Role, style: CardStyle = 'classic'): Kit =>
  style === 'club' ? clubKit(kind, role) : SPECIAL[kind] ?? { ...(role === 'POR' ? keeper : field), pattern: PATTERN[kind] ?? 'plain' };
