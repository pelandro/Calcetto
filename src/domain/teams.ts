import type { Role, Side } from './types';

export interface Candidate {
  id: string;
  /** null = ancora nessuna valutazione */
  overall: number | null;
  role: Role;
}

export type Split = Record<string, Side>;

/** Forza media di una squadra. Chi non ha Overall vale quanto la media dei presenti. */
export function strength(team: Candidate[], everyone: Candidate[]): number | null {
  const known = everyone.filter((c) => c.overall !== null);
  if (!team.length || !known.length) return null;
  const mean = known.reduce((s, c) => s + c.overall!, 0) / known.length;
  return team.reduce((s, c) => s + (c.overall ?? mean), 0) / team.length;
}

export function randomSplit(list: Candidate[], rnd: () => number = Math.random): Split {
  const shuffled = shuffle(list, rnd);
  // con i giocatori dispari, il posto in piu' va a sorte
  const half = list.length % 2 && rnd() < 0.5 ? Math.ceil(list.length / 2) : Math.floor(list.length / 2);
  return Object.fromEntries(shuffled.map((c, i) => [c.id, i < half ? 'A' : 'B']));
}

/**
 * Divide in due squadre equilibrate per Overall, senza mettere due portieri dalla stessa parte.
 * Ogni chiamata sceglie a caso fra le soluzioni quasi pari alla migliore: si puo' ripremere
 * finche' il gruppo e' contento. `last`: le squadre dell'ultima volta; a pari equilibrio si preferiscono compagni diversi.
 */
export function balancedSplit(list: Candidate[], rnd: () => number = Math.random, last?: Split): Split {
  const n = list.length;
  if (n < 2) return Object.fromEntries(list.map((c) => [c.id, 'A']));
  const sizeA = Math.floor(n / 2);
  const solutions = new Map<string, { a: Set<number>; cost: number }>();
  const consider = (a: Set<number>) => {
    const key = [...a].sort((x, y) => x - y).join();
    if (!solutions.has(key)) solutions.set(key, { a, cost: cost(list, a) });
  };

  if (n <= 14) {
    const pick: number[] = [];
    const visit = (from: number) => {
      if (pick.length === sizeA) return consider(new Set(pick));
      for (let i = from; i <= n - (sizeA - pick.length); i++) {
        pick.push(i);
        visit(i + 1);
        pick.pop();
      }
    };
    visit(0);
  } else {
    // gruppi grandi: partenze casuali migliorate a scambi
    for (let t = 0; t < 60; t++) {
      let a = new Set(shuffle([...list.keys()], rnd).slice(0, sizeA));
      let best = cost(list, a);
      for (let improved = true; improved; ) {
        improved = false;
        for (const i of [...a]) {
          for (let j = 0; j < n; j++) {
            if (a.has(j) || !a.has(i)) continue;
            const next = new Set(a);
            next.delete(i);
            next.add(j);
            const c = cost(list, next);
            if (c < best - 1e-9) {
              a = next;
              best = c;
              improved = true;
            }
          }
        }
      }
      consider(a);
    }
  }

  const all = [...solutions.values()].sort((x, y) => x.cost - y.cost);
  let good = all.filter((s) => s.cost <= all[0].cost + 0.75);
  if (last) {
    // fra quelle equilibrate, le meta' che rimettono insieme meno coppie
    const again = good.map((s) => ({ s, n: repeated(list, s.a, last) })).sort((x, y) => x.n - y.n || x.s.cost - y.s.cost);
    good = again.filter((x) => x.n <= again[0].n + 1).map((x) => x.s);
  }
  good = good.slice(0, 12);
  const { a } = good[Math.floor(rnd() * good.length)];
  const flip = rnd() < 0.5;
  return Object.fromEntries(list.map((c, i) => [c.id, a.has(i) !== flip ? 'A' : 'B']));
}

/** Quante coppie dell'ultima volta si ritrovano dalla stessa parte. */
function repeated(list: Candidate[], a: Set<number>, last: Split): number {
  let n = 0;
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const side = last[list[i].id];
    if (side && side === last[list[j].id] && a.has(i) === a.has(j)) n++;
  }
  return n;
}

/** Differenza di Overall medio, piu' penalita' quando i ruoli sono distribuiti male. */
function cost(list: Candidate[], a: Set<number>): number {
  const teamA = list.filter((_, i) => a.has(i));
  const teamB = list.filter((_, i) => !a.has(i));
  const sa = strength(teamA, list);
  const sb = strength(teamB, list);
  const gap = sa === null || sb === null ? 0 : Math.abs(sa - sb);
  const diff = (r: Role) => Math.abs(count(teamA, r) - count(teamB, r));
  const uneven = (r: Role, w: number) => Math.max(0, diff(r) - (count(list, r) % 2)) * w;
  return gap + uneven('POR', 6) + uneven('DIF', 0.6) + uneven('ATT', 0.6) + uneven('CEN', 0.3);
}

const count = (t: Candidate[], r: Role) => t.filter((c) => c.role === r).length;

function shuffle<T>(list: T[], rnd: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
