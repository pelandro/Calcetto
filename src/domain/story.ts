import { joinNames } from '@/lib/format';
import type { Side } from './types';

/** Una partita giocata con chi c'era: quanto basta per raccontarla, senza bisogno di voti. */
export interface Game {
  id: string;
  starts_at: string;
  internal: boolean;
  score_a: number;
  score_b: number;
  players: { id: string; team: Side; goals: number; assists: number }[];
}

type Player = Game['players'][number];

/** Quante frasi al massimo: oltre diventa un verbale. */
const LINES = 3;
const PRESENCES = [10, 25, 50, 75, 100, 150, 200, 300];
/** Sotto queste partite "di sempre" non vuol dire ancora niente. */
const HISTORY = 3;

const margin = (g: Game) => Math.abs(g.score_a - g.score_b);
const total = (g: Game) => g.score_a + g.score_b;
const won = (g: Game, side: Side) => (side === 'A' ? g.score_a > g.score_b : g.score_b > g.score_a);
const lost = (g: Game, side: Side) => (side === 'A' ? g.score_a < g.score_b : g.score_b < g.score_a);

/** Quante partite di fila, andando indietro, rispettano la regola. */
function run<T>(list: T[], ok: (x: T) => boolean): number {
  let n = 0;
  for (let i = list.length - 1; i >= 0 && ok(list[i]); i--) n++;
  return n;
}

/**
 * Il racconto di una partita in poche frasi, ricavato solo da presenze, gol e risultati.
 * Mai prese in giro: si dice cosa e' riuscito, non chi ha giocato male.
 */
export function matchStory(games: Game[], matchId: string, name: (id: string) => string): string[] {
  const ordered = [...games].sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const at = ordered.findIndex((g) => g.id === matchId);
  if (at < 0) return [];
  const now = ordered[at];
  const before = ordered.slice(0, at);
  const past = new Map<string, { game: Game; p: Player }[]>();
  for (const game of before) for (const p of game.players) past.set(p.id, [...(past.get(p.id) ?? []), { game, p }]);
  const people = now.players.map((p) => ({ p, past: past.get(p.id) ?? [], all: [...(past.get(p.id) ?? []), { game: now, p }] }))
    .sort((a, b) => name(a.p.id).localeCompare(name(b.p.id), 'it'));

  const lines: { weight: number; text: string }[] = [];
  const said = new Set<string>();
  // ognuno compare in una frase sola: cosi' il racconto parla di piu' persone
  const tell = (weight: number, ids: string[], text: (who: string) => string) => {
    const fresh = ids.filter((id) => !said.has(id)).slice(0, 3);
    if (!fresh.length) return;
    fresh.forEach((id) => said.add(id));
    lines.push({ weight, text: text(joinNames(fresh.map(name))) });
  };
  /** Chi ha il valore piu' alto, se arriva alla soglia. */
  const best = (value: (x: (typeof people)[number]) => number, min: number) => {
    const list = people.filter((x) => !said.has(x.p.id)).map((x) => ({ id: x.p.id, v: value(x) })).filter((x) => x.v >= min);
    const top = Math.max(...list.map((x) => x.v));
    return { top, ids: list.filter((x) => x.v === top).map((x) => x.id) };
  };
  const say = (weight: number, value: (x: (typeof people)[number]) => number, min: number, text: (who: string, v: number) => string) => {
    const { top, ids } = best(value, min);
    tell(weight, ids, (who) => text(who, top));
  };

  say(1, (x) => x.p.goals, 3, (who, v) => (v === 3 ? `Tripletta di ${who}.` : v === 4 ? `Poker di ${who}.` : `${v} gol di ${who}.`));
  say(2, (x) => (x.p.goals ? run(x.all, (h) => h.p.goals > 0) : 0), 3, (who, v) => `${who}: a segno da ${v} partite di fila.`);
  say(3, (x) => (won(now, x.p.team) ? run(x.all, (h) => won(h.game, h.p.team)) : 0), 3, (who, v) => `${v} vittorie di fila per ${who}.`);
  {
    const { top, ids } = best((x) => (won(now, x.p.team) ? run(x.past, (h) => !won(h.game, h.p.team)) : 0), 3);
    tell(4, ids, (who) => `${who} ${ids.length > 1 ? 'tornano' : 'torna'} a vincere dopo ${top} partite.`);
  }
  for (const n of PRESENCES) tell(5, people.filter((x) => x.all.length === n).map((x) => x.p.id), (who) => `Presenza numero ${n} per ${who}.`);
  say(6, (x) => (x.p.goals && x.past.length >= 5 && x.past.every((h) => !h.p.goals) ? x.all.length : 0), 6, (who, v) => `Primo gol di ${who}, alla partita numero ${v}.`);
  say(7, (x) => x.p.assists, 3, (who, v) => `${v} assist di ${who}.`);

  // due che insieme non avevano mai vinto
  pairs: for (const [i, a] of people.entries()) for (const b of people.slice(i + 1)) {
    if (a.p.team !== b.p.team || !won(now, a.p.team) || said.has(a.p.id) || said.has(b.p.id)) continue;
    const together = a.past.filter((h) => h.game.players.some((p) => p.id === b.p.id && p.team === h.p.team));
    if (together.length >= 2 && !together.some((h) => won(h.game, h.p.team))) {
      tell(8, [a.p.id, b.p.id], (who) => `Prima vittoria insieme per ${who}.`);
      break pairs;
    }
  }
  if (before.length >= HISTORY) tell(9, people.filter((x) => !x.past.length).map((x) => x.p.id), (who) => `Esordio per ${who}.`);

  const score = `${now.score_a}-${now.score_b}`;
  if (before.length >= HISTORY && before.every((g) => total(g) < total(now))) lines.push({ weight: 4.5, text: `Mai così tanti gol: ${total(now)} in una partita.` });
  if (before.length >= HISTORY && margin(now) >= 4 && before.every((g) => margin(g) < margin(now))) lines.push({ weight: 4.6, text: `Lo scarto più largo di sempre: ${score}.` });
  else if (margin(now) === 1) lines.push({ weight: 10, text: 'Decisa per un gol solo.' });
  else if (margin(now) === 0 && total(now) > 0) lines.push({ weight: 10, text: `Pari e patta: ${score}.` });

  return lines.sort((a, b) => a.weight - b.weight).slice(0, LINES).map((l) => l.text);
}

/** Sotto queste partite da avversari una percentuale non dice niente. */
const AGAINST = 3;

/** Contro chi si perde piu' spesso: solo se succede piu' di una volta su due. */
export function nemesisOf(games: Game[], id: string): { rival: string; losses: number; played: number } | null {
  const against = new Map<string, { losses: number; played: number }>();
  for (const g of games) {
    const me = g.players.find((p) => p.id === id);
    if (!me) continue;
    for (const p of g.players) {
      if (p.team === me.team) continue;
      const x = against.get(p.id) ?? { losses: 0, played: 0 };
      against.set(p.id, { played: x.played + 1, losses: x.losses + Number(lost(g, me.team)) });
    }
  }
  const worst = [...against].filter(([, x]) => x.played >= AGAINST && x.losses * 2 > x.played)
    .sort(([, a], [, b]) => b.losses / b.played - a.losses / a.played || b.played - a.played)[0];
  return worst ? { rival: worst[0], ...worst[1] } : null;
}

/** I numeri di squadra quando contano tutte le partite, anche quelle fra di noi. */
export function teamTotals(matches: { internal?: boolean; score_a: number | null; score_b: number | null }[]) {
  const played = matches.filter((m) => m.score_a !== null && m.score_b !== null) as { internal?: boolean; score_a: number; score_b: number }[];
  const inside = played.filter((m) => m.internal);
  const outside = played.filter((m) => !m.internal);
  return {
    played: played.length,
    outside: outside.length,
    wins: outside.filter((m) => m.score_a > m.score_b).length,
    draws: inside.filter((m) => m.score_a === m.score_b).length,
    winsA: inside.filter((m) => m.score_a > m.score_b).length,
    winsB: inside.filter((m) => m.score_b > m.score_a).length,
    /** I gol dei nostri: contro altri solo i nostri, fra di noi tutti. */
    goals: outside.reduce((n, m) => n + m.score_a, 0) + inside.reduce((n, m) => n + m.score_a + m.score_b, 0),
  };
}
