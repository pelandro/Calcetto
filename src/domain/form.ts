/**
 * I dati sotto un modulo aperto sono cambiati: i campi ancora com'erano prendono il valore nuovo,
 * quelli gia' toccati da chi scrive restano suoi.
 */
export function rebase<T extends object>(form: T, before: T, now: T): T {
  const next = { ...form };
  for (const k of Object.keys(now) as (keyof T)[]) if (form[k] === before[k]) next[k] = now[k];
  return next;
}

export const sameFields = <T extends object>(a: T, b: T) => (Object.keys(b) as (keyof T)[]).every((k) => a[k] === b[k]);
