import type { Foot } from './types';

export const FOOT_LABEL: Record<Foot, string> = { right: 'Destro', left: 'Sinistro', both: 'Entrambi' };

/** Anni compiuti a una certa data. Il giorno e' scritto come 1998-05-04, senza fuso orario di mezzo. */
export function ageOn(birth: string | null | undefined, now = new Date()): number | null {
  if (!birth) return null;
  const [y, m, d] = birth.split('-').map(Number);
  return now.getFullYear() - y - (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d) ? 1 : 0);
}

/** Mette le barre mentre si scrive: "0405199" diventa "04/05/199". */
export const typeBirth = (text: string) => {
  const n = text.replace(/\D/g, '').slice(0, 8);
  return [n.slice(0, 2), n.slice(2, 4), n.slice(4)].filter(Boolean).join('/');
};
export const birthText = (iso: string | null) => (iso ? iso.split('-').reverse().join('/') : '');

/** "04/05/1998" diventa "1998-05-04". Vuoto: null. Una data che non esiste, nel futuro o fuori dal mondo: undefined. */
export function parseBirth(text: string, now = new Date()): string | null | undefined {
  if (!text) return null;
  const [, d, m, y] = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(text)?.map(Number) ?? [];
  const date = new Date(y, m - 1, d);
  if (!y || y < 1920 || date.getMonth() !== m - 1 || date.getDate() !== d || date > now) return undefined;
  return text.split('/').reverse().join('-');
}

/** Sigla di chi non ne ha scelta una: le prime tre lettere del nome, come sul tabellone. */
export const tagOf = (name: string, tag?: string | null) =>
  tag || name.normalize('NFD').replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase();

export const parseShirt = (text: string) => (text === '' ? null : Number(text));

/** Chi fra le persone date ha gia' quel numero di maglia. */
export const shirtHolder = <M extends { id: string; shirt_number?: number | null }>(people: M[], n: number | null, except?: string) =>
  n === null ? undefined : people.find((m) => m.id !== except && m.shirt_number === n);
