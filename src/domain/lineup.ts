import type { Match, Role, RosterEntry, Side } from './types';

/** Quanti si gioca per squadra. Nel database ci sono i posti in campo delle due squadre insieme. */
export const perSide = (m: Pick<Match, 'max_players'>) => Math.ceil(m.max_players / 2);
export const versus = (n: number) => `${n} contro ${n}`;

/** Nome di chi ci sta di fronte quando non se ne scrive uno. */
export const OPPONENT = 'Avversari';

/** Per chi dei nostri quella volta gioca dall'altra parte. */
export const withThem = (opponent: string) => (opponent === OPPONENT ? 'Con gli avversari' : `Con ${opponent}`);

/** "Contro Bar Sport, 7 contro 7" */
export const formatLine = (m: Pick<Match, 'max_players' | 'team_b_name'>) => (m.team_b_name === OPPONENT ? versus(perSide(m)) : `Contro ${m.team_b_name}, ${versus(perSide(m))}`);

/** Moduli piu' usati, per numero di giocatori senza il portiere. A parita' di tutto si propone il primo. */
const FORMATIONS: string[][] = [
  [], ['1'], ['1-1', '2'], ['2-1', '1-2', '1-1-1'],
  ['1-2-1', '2-2', '2-1-1', '1-1-2', '3-1'],
  ['2-2-1', '2-1-2', '3-2', '1-3-1', '3-1-1'],
  ['2-3-1', '3-2-1', '3-1-2', '2-2-2', '3-3'],
  ['3-3-1', '3-2-2', '2-3-2', '2-4-1', '4-2-1'],
  ['3-3-2', '3-2-3', '4-3-1', '3-4-1', '2-4-2', '4-2-2'],
  ['4-3-2', '3-4-2', '4-4-1', '3-3-3', '4-2-3'],
  ['4-4-2', '4-3-3', '3-5-2', '4-2-3-1', '3-4-3', '5-3-2', '4-3-1-2'],
  ['4-4-3', '4-5-2', '5-4-2'], ['4-4-4', '5-4-3', '4-5-3'], ['5-4-4', '4-5-4', '5-5-3'], ['5-5-4', '5-4-5', '4-6-4'],
];
export const formationsFor = (n: number) => FORMATIONS[Math.max(1, Math.min(n - 1, FORMATIONS.length - 1))];
const linesOf = (formation: string) => formation.split('-').map(Number);
export const fits = (formation: string | null | undefined, n: number): formation is string => !!formation && linesOf(formation).reduce((a, b) => a + b, 1) === n;

/** Posto in campo: 0..1 da sinistra e dall'alto. Si attacca verso l'alto, il posto 0 e' la porta. */
export interface Place { x: number; y: number; role: Role }

export function placesOf(formation: string): Place[] {
  const lines = linesOf(formation);
  const last = lines.length - 1;
  return [
    { x: 0.5, y: 1, role: 'POR' },
    ...lines.flatMap((m, l) => {
      const role: Role = !last ? 'CEN' : l === 0 ? 'DIF' : l === last ? 'ATT' : 'CEN';
      return Array.from({ length: m }, (_, i): Place => ({ x: (i + 0.5) / m, y: 1 - (l + 1) / lines.length, role }));
    }),
  ];
}

export interface Lineup {
  formation: string;
  /** Chi sta in ogni posto, nell'ordine di placesOf. */
  field: (string | null)[];
  /** Con noi, ma parte dalla panchina. */
  bench: string[];
  /** Dei nostri, ma questa volta gioca con gli avversari. */
  others: string[];
  /** Ruolo in questa partita di chi non ha un posto sul campo. Chi ce l'ha prende quello del posto. */
  roles?: Record<string, Role>;
}

export interface Skills { role: Role; second?: Role | null }
export type SkillsOf = (id: string) => Skills;

const LINE: Partial<Record<Role, number>> = { DIF: 1, CEN: 2, ATT: 3 };

/** Quanto e' fuori posto un giocatore: zero nel suo ruolo, tanto un attaccante in porta. */
function misfit({ role, second }: Skills, place: Role): number {
  if (role === place) return 0;
  if (second === place) return 1;
  if (role === 'JOL') return place === 'POR' ? 6 : 2;
  if (place === 'POR') return 8;
  if (role === 'POR') return 5;
  return 2 + Math.abs(LINE[role]! - LINE[place]!);
}

/**
 * Mette ognuno il piu' vicino possibile al suo ruolo. Prima un posto a testa in ordine di risposta,
 * dal centro verso le fasce; poi si scambiano due posti finche' lo scambio migliora l'insieme.
 */
function assign(ids: string[], places: Place[], skills: SkillsOf, start: (string | null)[] = places.map(() => null)): (string | null)[] {
  const field = [...start];
  const cost = (id: string | null, p: number) => (id ? misfit(skills(id), places[p].role) : 0);
  const free = () => places.map((_, i) => i).filter((i) => !field[i]).sort((a, b) => Math.abs(places[a].x - 0.5) - Math.abs(places[b].x - 0.5));
  for (const id of ids) {
    const at = free().reduce((best, i) => (best < 0 || cost(id, i) < cost(id, best) ? i : best), -1);
    if (at >= 0) field[at] = id;
  }
  const mine = new Set(ids);
  for (let better = true; better; ) {
    better = false;
    for (let a = 0; a < field.length; a++) for (let b = a + 1; b < field.length; b++) {
      // chi era gia' stato messo a mano non si tocca
      if ((field[a] && !mine.has(field[a]!)) || (field[b] && !mine.has(field[b]!))) continue;
      if (cost(field[a], b) + cost(field[b], a) < cost(field[a], a) + cost(field[b], b)) {
        [field[a], field[b]] = [field[b], field[a]];
        better = true;
      }
    }
  }
  return field;
}

/** Formazione di partenza: i primi a rispondere in campo, gli altri in panchina. Un portiere, se c'e', parte sempre. */
export function autoLineup(ids: string[], formation: string, skills: SkillsOf, others: string[] = []): Lineup {
  const places = placesOf(formation);
  const start = ids.slice(0, places.length);
  const bench = ids.slice(places.length);
  const keeper = bench.findIndex((id) => skills(id).role === 'POR');
  if (keeper >= 0 && !start.some((id) => skills(id).role === 'POR')) {
    const [id] = bench.splice(keeper, 1);
    bench.unshift(start.pop()!);
    start.push(id);
  }
  return { formation, field: assign(start, places, skills), bench, others };
}

/** Il modulo che fa giocare piu' gente nel suo ruolo. Senza ancora nessuno, il piu' comune. */
export function suggestFormation(ids: string[], n: number, skills: SkillsOf): string {
  const cost = (f: string) => {
    const places = placesOf(f);
    return autoLineup(ids, f, skills).field.reduce((sum, id, i) => sum + (id ? misfit(skills(id), places[i].role) : 0), 0);
  };
  return formationsFor(n).map((f) => ({ f, cost: cost(f) })).reduce((a, b) => (b.cost < a.cost ? b : a)).f;
}

export const placed = (l: Lineup) => [...l.field.filter((x): x is string => !!x), ...l.bench, ...l.others];
export const oursOf = (l: Lineup) => [...l.field.filter((x): x is string => !!x), ...l.bench];

/** Toglie chi non c'e' piu' e fa entrare chi e' arrivato dopo: in un posto libero, altrimenti in panchina. */
export function reconcile(l: Lineup, ids: string[], skills: SkillsOf): Lineup {
  const ok = new Set(ids);
  const field = l.field.map((id) => (id && ok.has(id) ? id : null));
  const here = new Set(placed(l));
  const late = ids.filter((id) => !here.has(id));
  if (!late.length && placed(l).every((id) => ok.has(id))) return l;
  const room = field.filter((x) => !x).length;
  return {
    ...l,
    field: assign(late.slice(0, room), placesOf(l.formation), skills, field),
    bench: [...l.bench.filter((id) => ok.has(id)), ...late.slice(room)],
    others: l.others.filter((id) => ok.has(id)),
  };
}

/** La formazione salvata. Se nessuno ha un posto (partite vecchie, squadre appena divise) si dispone per ruolo. */
export function savedLineup(match: Pick<Match, 'max_players' | 'formation'>, roster: Pick<RosterEntry, 'member_id' | 'team' | 'spot' | 'played_role'>[], skills: SkillsOf): Lineup {
  const ours = roster.filter((r) => r.team === 'A');
  const others = roster.filter((r) => r.team === 'B').map((r) => r.member_id);
  const roles = Object.fromEntries(roster.flatMap((r) => (r.team && r.played_role ? [[r.member_id, r.played_role]] : [])));
  const n = perSide(match);
  const mine: SkillsOf = (id) => ({ ...skills(id), role: roles[id] ?? skills(id).role });
  const formation = fits(match.formation, n) ? match.formation : suggestFormation(ours.map((r) => r.member_id), n, mine);
  const size = placesOf(formation).length;
  if (!ours.some((r) => r.spot != null && r.spot < size)) {
    return { ...autoLineup(ours.map((r) => r.member_id), formation, mine, others), roles };
  }
  const at = new Map(ours.map((r) => [r.spot, r.member_id]));
  const field = Array.from({ length: size }, (_, i) => at.get(i) ?? null);
  return { formation, field, bench: ours.filter((r) => !field.includes(r.member_id)).map((r) => r.member_id), others, roles };
}

/**
 * La formazione da mostrare prima della partita: quella pubblicata, oppure ognuno nel suo ruolo in attesa che qualcuno
 * la sistemi. Chi conferma dopo entra da solo.
 */
export function currentLineup(match: Pick<Match, 'max_players' | 'formation'>, squad: Parameters<typeof savedLineup>[1], skills: SkillsOf): { lineup: Lineup; published: boolean } {
  const ids = squad.map((r) => r.member_id);
  const published = squad.some((r) => r.team);
  return { published, lineup: published ? reconcile(savedLineup(match, squad, skills), ids, skills) : autoLineup(ids, suggestFormation(ids, perSide(match), skills), skills) };
}

export type Target = number | 'bench' | 'others' | 'out';

/** Sposta un giocatore. Se il posto e' occupato i due si scambiano; chi esce per far entrare un altro va in panchina. */
export function move(l: Lineup, id: string, to: Target): Lineup {
  const from = l.field.indexOf(id);
  const next: Lineup = { ...l, field: l.field.map((x) => (x === id ? null : x)), bench: l.bench.filter((x) => x !== id), others: l.others.filter((x) => x !== id) };
  if (typeof to === 'number') {
    const was = l.field[to];
    if (was === id) return l;
    next.field[to] = id;
    if (was && from >= 0) next.field[from] = was;
    else if (was) next.bench = [was, ...next.bench];
  } else if (to === 'bench') next.bench.push(id);
  else if (to === 'others') next.others.push(id);
  return next;
}

/** Fa entrare qualcuno senza scegliere dove: il posto libero piu' adatto, o la panchina. */
export const enter = (l: Lineup, id: string, skills: SkillsOf): Lineup => {
  const rest = move(l, id, 'out');
  return reconcile(rest, [...placed(rest), id], skills);
};

/** Cambia modulo tenendo gli stessi in campo, ognuno nella zona dove stava. */
export function reshape(l: Lineup, formation: string, skills: SkillsOf): Lineup {
  const places = placesOf(l.formation);
  const now = new Map(l.field.flatMap((id, i) => (id ? [[id, places[i].role] as const] : [])));
  const next = autoLineup([...now.keys()], formation, (id) => ({ role: now.get(id)!, second: skills(id).role }), l.others);
  return { ...next, bench: [...next.bench, ...l.bench], roles: l.roles };
}

export const sidesOf = (l: Lineup): Record<string, Side> => ({
  ...Object.fromEntries(oursOf(l).map((id) => [id, 'A' as const])),
  ...Object.fromEntries(l.others.map((id) => [id, 'B' as const])),
});

/** Il ruolo in questa partita: quello del posto in campo, altrimenti il solito. */
export function playedRoles(l: Lineup, skills: SkillsOf): Record<string, Role> {
  const places = placesOf(l.formation);
  return Object.fromEntries(placed(l).map((id) => { const i = l.field.indexOf(id); return [id, i >= 0 ? places[i].role : (l.roles?.[id] ?? skills(id).role)]; }));
}
export const spotsOf = (l: Lineup): Record<string, number> => Object.fromEntries(l.field.flatMap((id, i) => (id ? [[id, i]] : [])));
