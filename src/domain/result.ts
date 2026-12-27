import type { Goal, Role, Side } from './types';

export interface DraftGoal {
  team: Side;
  scorer_id: string;
  assist_id: string | null;
  own_goal: boolean;
}

export interface ResultDraft {
  sides: Record<string, Side>;
  roles: Record<string, Role>;
  goals: DraftGoal[];
  /** Gol di cui nessuno ricorda il marcatore, per squadra. */
  unknown: Record<Side, number>;
}

export const other = (s: Side): Side => (s === 'A' ? 'B' : 'A');

export const scoreOf = (d: ResultDraft): Record<Side, number> => ({
  A: d.goals.filter((g) => g.team === 'A').length + d.unknown.A,
  B: d.goals.filter((g) => g.team === 'B').length + d.unknown.B,
});

export function addGoal(d: ResultDraft, scorer: string, ownGoal: boolean): ResultDraft {
  const side = d.sides[scorer];
  if (!side) return d;
  const goal: DraftGoal = { team: ownGoal ? other(side) : side, scorer_id: scorer, assist_id: null, own_goal: ownGoal };
  return { ...d, goals: [...d.goals, goal] };
}

export const setAssist = (d: ResultDraft, index: number, assist: string | null): ResultDraft => ({
  ...d,
  goals: d.goals.map((g, i) => (i === index ? { ...g, assist_id: assist } : g)),
});

export const removeGoal = (d: ResultDraft, index: number): ResultDraft => ({ ...d, goals: d.goals.filter((_, i) => i !== index) });

/**
 * Sposta o toglie un giocatore. I gol gia' inseriti restano coerenti: seguono il marcatore
 * nella nuova squadra, e perdono l'assist se i due non giocano piu' insieme.
 */
export function assignSide(d: ResultDraft, id: string, side: Side | null): ResultDraft {
  const sides = { ...d.sides };
  if (side) sides[id] = side;
  else delete sides[id];
  const goals = d.goals.flatMap((g) => {
    const s = sides[g.scorer_id];
    if (!s) return [];
    const team = g.own_goal ? other(s) : s;
    const assist_id = g.assist_id && sides[g.assist_id] === team ? g.assist_id : null;
    return [{ ...g, team, assist_id }];
  });
  return { ...d, sides, goals };
}

/** Punteggio progressivo dopo ogni gol, per l'elenco. */
export function runningScore(goals: Pick<Goal, 'team'>[]): string[] {
  let a = 0;
  let b = 0;
  return goals.map((g) => {
    if (g.team === 'A') a++;
    else b++;
    return `${a}-${b}`;
  });
}

export function resultProblem(d: ResultDraft): string | null {
  const sides = Object.values(d.sides);
  if (!sides.includes('A') || !sides.includes('B')) return 'Metti almeno un giocatore per squadra.';
  return null;
}
