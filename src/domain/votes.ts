export const VOTE_MIN = 4;
export const VOTE_MAX = 10;
export const VOTE_STEP = 0.5;
export const VOTE_SCALE = Array.from({ length: 13 }, (_, i) => VOTE_MIN + i * VOTE_STEP);

export const isValidVote = (v: number) => v >= VOTE_MIN && v <= VOTE_MAX && Number.isInteger(v * 2);

/** Posizione 0..1 sulla barra -> voto, agganciato al mezzo punto. */
export function voteAt(fraction: number): number {
  'worklet';
  const f = Math.min(1, Math.max(0, fraction));
  return VOTE_MIN + Math.round(f * 12) * VOTE_STEP;
}

/** Parola che accompagna il voto mentre si trascina, nel gergo delle pagelle. */
export function voteWord(v: number): string {
  if (v < 5) return 'Da dimenticare';
  if (v < 6) return 'Sottotono';
  if (v < 6.5) return 'Sufficiente';
  if (v < 7) return 'Più che sufficiente';
  if (v < 8) return 'Buona partita';
  if (v < 9) return 'Grande partita';
  if (v < 10) return 'Dominante';
  return 'Perfetto';
}
