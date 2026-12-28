import { roleOrder } from './roles';
import type { Role, Side } from './types';

export interface Spot {
  /** Posizione sul campo coricato, da 0 a 1. */
  x: number;
  y: number;
  state: 'going' | 'maybe' | 'free';
  id?: string;
}
export interface OnPitch { id: string; role: Role; team: Side | null }

/** Posti di una meta' campo dalla porta in avanti: il portiere, poi una, due o tre linee. */
function half(n: number): { x: number; y: number }[] {
  const out = n - 1;
  if (out <= 0) return n > 0 ? [{ x: 0.09, y: 0.5 }] : [];
  const lines = out <= 2 ? 1 : out <= 6 ? 2 : 3;
  const xs = [[0.3], [0.25, 0.42], [0.2, 0.32, 0.44]][lines - 1];
  const spots = [{ x: 0.09, y: 0.5 }];
  for (let l = 0, left = out; l < lines; l++) {
    const m = Math.ceil(left / (lines - l));
    for (let i = 0; i < m; i++) spots.push({ x: xs[l], y: (i + 0.5) / m });
    left -= m;
  }
  return spots;
}

/**
 * Mette sul campo chi ha risposto. Con le squadre fatte ogni meta' e' una squadra; prima sono solo posti,
 * riempiti un po' di qua e un po' di la'. In porta ci va un portiere, se c'e', altrimenti quel posto si occupa per ultimo.
 */
export function pitchSpots(going: OnPitch[], maybe: number, max: number): Spot[] {
  const sides: OnPitch[][] = [[], []];
  for (const p of going) if (p.team) sides[p.team === 'A' ? 0 : 1].push(p);
  const caps = [Math.max(Math.ceil(max / 2), sides[0].length), 0];
  caps[1] = Math.max(max - caps[0], sides[1].length);
  const next = (used: number[]) => (used[0] - used[1] <= 0 && used[0] < caps[0]) || used[1] >= caps[1] ? 0 : 1;
  const loose = going.filter((p) => !p.team);
  // prima i portieri, cosi' due portieri finiscono in due porte diverse
  for (const p of [...loose.filter((x) => x.role === 'POR'), ...loose.filter((x) => x.role !== 'POR')]) sides[next(sides.map((s) => s.length))].push(p);

  const spots: Spot[][] = sides.map((people, s) => {
    const places = half(Math.max(caps[s], people.length)).map((p) => (s ? { x: 1 - p.x, y: 1 - p.y } : p));
    const keeper = people.find((p) => p.role === 'POR');
    const others = people.filter((p) => p !== keeper).sort((a, b) => roleOrder(a.role) - roleOrder(b.role));
    const order = [...places.slice(1), places[0]];
    const placed: Spot[] = keeper ? [{ ...places[0], state: 'going', id: keeper.id }] : [];
    const open = keeper ? order.slice(0, -1) : order;
    return [...placed, ...open.map((p, i): Spot => ({ ...p, state: others[i] ? 'going' : 'free', id: others[i]?.id }))];
  });

  const free = spots.map((s) => s.filter((p) => p.state === 'free'));
  for (let i = 0; i < maybe; i++) {
    const s = free[0].length >= free[1].length ? 0 : 1;
    const spot = free[s].shift();
    if (spot) spot.state = 'maybe';
  }
  return spots.flat();
}
