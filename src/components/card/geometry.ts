/** Dimensioni di progetto della carta: tutto il resto e' in proporzione. */
export const CARD_W = 320;
export const CARD_H = 456;
export const CORNER = 20;
export const CHALK_INSET = 14;

/**
 * Rettangolo con gli angoli scavati ad arco: le lunette del calcio d'angolo.
 * E' la sagoma firma dell'app, usata da carte e biglietti partita.
 */
export function lunettaPath(w: number, h: number, r: number, inset = 0): string {
  const R = r + inset;
  // punto in cui l'arco centrato nell'angolo incontra la linea rientrata
  const k = Math.sqrt(Math.max(0, R * R - inset * inset));
  const i = inset;
  return [
    `M${k} ${i}`, `H${w - k}`, `A${R} ${R} 0 0 0 ${w - i} ${k}`,
    `V${h - k}`, `A${R} ${R} 0 0 0 ${w - k} ${h - i}`,
    `H${k}`, `A${R} ${R} 0 0 0 ${i} ${h - k}`,
    `V${k}`, `A${R} ${R} 0 0 0 ${k} ${i}`, 'Z',
  ].join(' ');
}

/** Granelli sempre uguali per la stessa carta. */
export function grains(count: number, seed: number, w = CARD_W, h = CARD_H) {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: count }, () => ({ x: rnd() * w, y: rnd() * h, r: 0.5 + rnd() * 1.4, o: 0.12 + rnd() * 0.4 }));
}
