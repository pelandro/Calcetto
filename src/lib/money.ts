/** Le quote viaggiano in centesimi: con i soldi niente virgola mobile. */
export const fmtEuro = (cents: number) => `${cents % 100 ? (cents / 100).toFixed(2).replace('.', ',') : cents / 100} €`;

/** Da quello che si scrive ("6", "6,5", "6.50 €") ai centesimi. Vuoto o zero: nessuna quota. `undefined`: non e' un importo. */
export function parseEuro(text: string): number | null | undefined {
  const t = text.replace(/[€\s]/g, '').replace(',', '.');
  if (!t) return null;
  if (!/^\d{1,3}(\.\d{0,2})?$/.test(t)) return undefined;
  return Math.round(Number(t) * 100) || null;
}
