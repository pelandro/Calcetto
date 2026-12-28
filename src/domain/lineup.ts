import type { Match, Role, RosterEntry, Side } from './types';

/** Quanti si gioca per squadra. Nel database ci sono i posti in campo delle due squadre insieme. */
export const perSide = (m: Pick<Match, 'max_players'>) => Math.ceil(m.max_players / 2);
export const versus = (n: number) => `${n} contro ${n}`;
/** Quanti dei nostri servono per giocare: la nostra meta', o tutti i posti se si gioca fra di noi. */
export const needed = (m: Pick<Match, 'max_players' | 'internal'>) => (m.internal ? m.max_players : perSide(m));

/** Nome di chi ci sta di fronte quando non se ne scrive uno. */
export const OPPONENT = 'Avversari';

/** Per chi dei nostri quella volta gioca dall'altra parte. */
export const withThem = (opponent: string) => (opponent === OPPONENT ? 'Con gli avversari' : `Con ${opponent}`);

/** "Contro Bar Sport, 7 contro 7", "Fra di noi, 5 contro 5" */
export const formatLine = (m: Pick<Match, 'max_players' | 'team_b_name' | 'internal'>) => {
  const size = versus(perSide(m));
  if (m.internal) return `Fra di noi, ${size}`;
  return m.team_b_name === OPPONENT ? size : `Contro ${m.team_b_name}, ${size}`;
};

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
  /** Dei nostri, ma questa volta gioca dall'altra parte: tutta la seconda squadra. */
  others: string[];
  /** Solo quando si gioca fra di noi: dove stanno in campo quelli di `others`. Chi manca qui e' in panchina. */
  rival?: { formation: string; field: (string | null)[] };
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

/**
 * La stessa formazione vista dall'altra squadra: la seconda diventa «la nostra» e viceversa. Cosi' spostare, cambiare
 * modulo e far entrare valgono per tutte e due senza rifare niente. Girata due volte torna com'era.
 */
export function flip(l: Lineup): Lineup {
  if (!l.rival) return l;
  const on = new Set(l.rival.field);
  return {
    formation: l.rival.formation,
    field: l.rival.field,
    bench: l.others.filter((id) => !on.has(id)),
    others: oursOf(l),
    rival: { formation: l.formation, field: l.field },
    roles: l.roles,
  };
}

/** Due squadre nostre, ognuna nel modulo che le si adatta. */
export function pairLineup(a: string[], b: string[], n: number, skills: SkillsOf): Lineup {
  const side = (ids: string[]) => autoLineup(ids, suggestFormation(ids, n, skills), skills);
  const second = side(b);
  return { ...side(a), others: b, rival: { formation: second.formation, field: second.field } };
}

/**
 * Toglie chi non c'e' piu' e fa entrare chi e' arrivato dopo: in un posto libero, altrimenti in panchina.
 * Fra di noi chi arriva va nella squadra che in quel momento ha meno gente.
 */
export function reconcile(l: Lineup, ids: string[], skills: SkillsOf): Lineup {
  const ok = new Set(ids);
  const here = new Set(placed(l));
  const late = ids.filter((id) => !here.has(id));
  if (!late.length && placed(l).every((id) => ok.has(id))) return l;
  const keep = (field: (string | null)[]) => field.map((id) => (id && ok.has(id) ? id : null));
  const next: Lineup = {
    ...l, field: keep(l.field), bench: l.bench.filter((id) => ok.has(id)), others: l.others.filter((id) => ok.has(id)),
    ...(l.rival && { rival: { ...l.rival, field: keep(l.rival.field) } }),
  };
  if (!next.rival) return join(next, late, skills);
  return late.reduce((now, id) => (oursOf(now).length <= now.others.length ? join(now, [id], skills) : flip(join(flip(now), [id], skills))), next);
}

/** Aggiunge alla squadra di casa: prima i posti liberi, poi la panchina. */
function join(l: Lineup, ids: string[], skills: SkillsOf): Lineup {
  const room = l.field.filter((x) => !x).length;
  return { ...l, field: assign(ids.slice(0, room), placesOf(l.formation), skills, l.field), bench: [...l.bench, ...ids.slice(room)] };
}

type Saved = Pick<Match, 'max_players' | 'formation' | 'internal' | 'formation_b'>;
type Placed = Pick<RosterEntry, 'member_id' | 'team' | 'spot' | 'played_role'>;

/** Una squadra salvata. Se nessuno ha un posto (partite vecchie, squadre appena divise) si dispone per ruolo. */
function savedSide(rows: Placed[], wanted: string | null | undefined, n: number, skills: SkillsOf) {
  const ids = rows.map((r) => r.member_id);
  const formation = fits(wanted, n) ? wanted : suggestFormation(ids, n, skills);
  const size = placesOf(formation).length;
  if (!rows.some((r) => r.spot != null && r.spot < size)) return autoLineup(ids, formation, skills);
  const at = new Map(rows.map((r) => [r.spot, r.member_id]));
  const field = Array.from({ length: size }, (_, i) => at.get(i) ?? null);
  return { formation, field, bench: ids.filter((id) => !field.includes(id)) };
}

/** La formazione salvata. */
export function savedLineup(match: Saved, roster: Placed[], skills: SkillsOf): Lineup {
  const ours = roster.filter((r) => r.team === 'A');
  const theirs = roster.filter((r) => r.team === 'B');
  const roles = Object.fromEntries(roster.flatMap((r) => (r.team && r.played_role ? [[r.member_id, r.played_role]] : [])));
  const n = perSide(match);
  const mine: SkillsOf = (id) => ({ ...skills(id), role: roles[id] ?? skills(id).role });
  const { formation, field, bench } = savedSide(ours, match.formation, n, mine);
  const lineup: Lineup = { formation, field, bench, others: theirs.map((r) => r.member_id), roles };
  if (!match.internal) return lineup;
  const second = savedSide(theirs, match.formation_b, n, mine);
  return { ...lineup, rival: { formation: second.formation, field: second.field } };
}

/**
 * La formazione da mostrare prima della partita: quella pubblicata, oppure ognuno nel suo ruolo in attesa che qualcuno
 * la sistemi. Chi conferma dopo entra da solo. Fra di noi, senza squadre pubblicate, i confermati si dividono a meta'.
 */
export function currentLineup(match: Saved, squad: Placed[], skills: SkillsOf): { lineup: Lineup; published: boolean } {
  const ids = squad.map((r) => r.member_id);
  const published = squad.some((r) => r.team);
  if (published) return { published, lineup: reconcile(savedLineup(match, squad, skills), ids, skills) };
  if (match.internal) return { published, lineup: pairLineup(ids.filter((_, i) => i % 2 === 0), ids.filter((_, i) => i % 2 === 1), perSide(match), skills) };
  return { published, lineup: autoLineup(ids, suggestFormation(ids, perSide(match), skills), skills) };
}

export type Target = number | 'bench' | 'others' | 'out';

/** Sposta un giocatore. Se il posto e' occupato i due si scambiano; chi esce per far entrare un altro va in panchina. */
export function move(l: Lineup, id: string, to: Target): Lineup {
  const from = l.field.indexOf(id);
  const next: Lineup = {
    ...l, field: l.field.map((x) => (x === id ? null : x)), bench: l.bench.filter((x) => x !== id), others: l.others.filter((x) => x !== id),
    ...(l.rival && { rival: { ...l.rival, field: l.rival.field.map((x) => (x === id ? null : x)) } }),
  };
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

/** Fa entrare qualcuno nella squadra di casa senza scegliere dove: il posto libero piu' adatto, o la panchina. */
export const enter = (l: Lineup, id: string, skills: SkillsOf): Lineup => join(move(l, id, 'out'), [id], skills);

/** Passa all'altra squadra. Se quella ha un campo suo, ci entra nel posto libero piu' adatto. */
export function changeSide(l: Lineup, id: string, skills: SkillsOf): Lineup {
  const next = move(l, id, 'others');
  return next.rival ? flip(enter(flip(next), id, skills)) : next;
}

/** "Con gli Scuri", "Con i Chiari": come si dice passare nell'altra squadra. */
export const joinSide = (name: string) => (name === 'Scuri' ? 'Con gli Scuri' : name === 'Chiari' ? 'Con i Chiari' : withThem(name));

/** Cambia modulo tenendo gli stessi in campo, ognuno nella zona dove stava. */
export function reshape(l: Lineup, formation: string, skills: SkillsOf): Lineup {
  const places = placesOf(l.formation);
  const now = new Map(l.field.flatMap((id, i) => (id ? [[id, places[i].role] as const] : [])));
  const next = autoLineup([...now.keys()], formation, (id) => ({ role: now.get(id)!, second: skills(id).role }), l.others);
  return { ...next, bench: [...next.bench, ...l.bench], roles: l.roles, ...(l.rival && { rival: l.rival }) };
}

export const sidesOf = (l: Lineup): Record<string, Side> => ({
  ...Object.fromEntries(oursOf(l).map((id) => [id, 'A' as const])),
  ...Object.fromEntries(l.others.map((id) => [id, 'B' as const])),
});

const spotsIn = (field: (string | null)[]): Record<string, number> => Object.fromEntries(field.flatMap((id, i) => (id ? [[id, i]] : [])));
/** Il posto di ognuno nella sua squadra: lo stesso numero nelle due squadre indica posti diversi. */
export const spotsOf = (l: Lineup): Record<string, number> => ({ ...spotsIn(l.field), ...(l.rival && spotsIn(l.rival.field)) });

/** Il ruolo in questa partita: quello del posto in campo, altrimenti il solito. */
export function playedRoles(l: Lineup, skills: SkillsOf): Record<string, Role> {
  const spots = spotsOf(l);
  const ours = placesOf(l.formation);
  const theirs = l.rival ? placesOf(l.rival.formation) : [];
  return Object.fromEntries(placed(l).map((id) => {
    const at = spots[id];
    const place = at === undefined ? undefined : (l.others.includes(id) ? theirs : ours)[at];
    return [id, place?.role ?? l.roles?.[id] ?? skills(id).role];
  }));
}
