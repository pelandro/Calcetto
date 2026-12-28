/** Dimensioni di progetto della carta: tutto il resto e' in proporzione. */
export const CARD_W = 320;
export const CARD_H = 456;
export const CORNER = 26;
/** Dove comincia la fascia con i dati, a sinistra e a destra: e' tagliata di sbieco. Sopra c'e' l'immagine. */
export const CUT = { full: [282, 250], compact: [326, 294] } as const;
/** Il gagliardetto con l'Overall, appeso in alto a sinistra. */
export const PENNANT = { x: 20, w: 104, h: 156, tip: 22 } as const;
