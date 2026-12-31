import { randomUUID } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import pg from 'pg';

const URL = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321';
// Chiave pubblica standard dello stack locale: non e' un segreto.
const KEY = process.env.SUPABASE_KEY ?? 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH';

export const uuid = randomUUID;
export const password = 'calcetto-123';

/** Accesso diretto al database: serve solo per spostare il tempo e verificare lo stato interno. */
export const db = new pg.Pool({
  connectionString: process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
  max: 4,
});
export const sql = async <T = any>(q: string, args: unknown[] = []) => (await db.query(q, args)).rows as T[];

export interface Player {
  name: string;
  email: string;
  userId: string;
  api: SupabaseClient;
  memberId: string;
}

export const newClient = () => createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });

export async function signUp(name: string, role = 'CEN'): Promise<Player> {
  const api = newClient();
  const email = `${name.toLowerCase()}-${uuid().slice(0, 8)}@test.local`;
  const { data, error } = await api.auth.signUp({ email, password, options: { data: { full_name: name } } });
  if (error) throw error;
  await ok(api.from('profiles').update({ primary_role: role }).eq('id', data.user!.id));
  return { name, email, userId: data.user!.id, api, memberId: '' };
}

/** Esegue e pretende successo. */
export async function ok<T = any>(p: PromiseLike<{ data: any; error: any }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(`${error.hint ?? error.code}: ${error.message}`);
  return data;
}

/** Esegue e pretende un rifiuto; restituisce il codice parlante (hint) o quello Postgres. */
export async function refused(p: PromiseLike<{ data: any; error: any }>): Promise<string> {
  const { data, error } = await p;
  if (!error) throw new Error(`doveva essere rifiutato, invece: ${JSON.stringify(data)}`);
  return error.code === 'P0001' ? error.hint : error.code;
}

const NAMES = ['Ale', 'Bruno', 'Carlo', 'Dario', 'Elio', 'Fabio', 'Gino', 'Hugo', 'Ivan', 'Luca', 'Marco'];

export async function makeLeague(size: number, settings: Record<string, number> = {}) {
  const players = await Promise.all(NAMES.slice(0, size).map((n) => signUp(n)));
  const admin = players[0];
  const leagueId: string = await ok(admin.api.rpc('create_league', { p_name: 'Lega Test', p_season_name: '2026/27' }));
  if (Object.keys(settings).length) await ok(admin.api.from('leagues').update(settings).eq('id', leagueId));
  const { invite_code } = await ok<any>(admin.api.from('leagues').select().eq('id', leagueId).single());
  for (const p of players.slice(1)) await ok(p.api.rpc('join_league', { p_code: invite_code }));
  const members = await ok<any[]>(admin.api.from('members_view').select().eq('league_id', leagueId));
  for (const p of players) p.memberId = members.find((m) => m.user_id === p.userId).id;
  const [season] = await ok<any[]>(admin.api.from('seasons').select().eq('league_id', leagueId));
  return { players, admin, leagueId, inviteCode: invite_code as string, seasonId: season.id as string };
}

/** I promemoria non partono di notte: per provarli la lega si mette dove ora e' mezzogiorno. */
export const atNoon = (leagueId: string) =>
  sql(`update public.leagues set timezone = (select name from pg_timezone_names where name like 'Etc/%' and (now() at time zone name)::time between '12:00' and '13:00' limit 1) where id = $1`, [leagueId]);

export const inHours = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();

export async function makeMatch(admin: Player, leagueId: string, over: Record<string, unknown> = {}) {
  const id = uuid();
  await ok(admin.api.rpc('create_match', {
    p_id: id, p_league: leagueId, p_starts_at: inHours(-2), p_duration: 60, p_venue: 'Campo Test',
    p_address: null, p_max_players: 10, p_notes: null, ...over,
  }));
  return id;
}

export const getMatch = (p: Player, id: string) => ok<any>(p.api.from('matches').select().eq('id', id).single());

export const lineup = (a: Player[], b: Player[]) => [
  ...a.map((p) => ({ member_id: p.memberId, team: 'A', role: null })),
  ...b.map((p) => ({ member_id: p.memberId, team: 'B', role: null })),
];

export async function saveResult(
  by: Player, matchId: string, a: Player[], b: Player[], score: [number, number], goals: object[] = [], extra: object = {},
) {
  const { version } = await getMatch(by, matchId);
  return by.api.rpc('save_result', {
    p_match: matchId, p_version: version, p_request: uuid(), p_score_a: score[0], p_score_b: score[1],
    p_lineup: lineup(a, b), p_goals: goals, ...extra,
  });
}

export function ballot(voter: Player, matchId: string, all: Player[], score: (target: Player) => number, request = uuid()) {
  return voter.api.rpc('submit_ballot', {
    p_match: matchId, p_request: request,
    p_votes: all.filter((p) => p !== voter).map((p) => ({ member_id: p.memberId, score: score(p) })),
  });
}

/** Partita completa: risultato e votazione di tutti. */
export async function playMatch(
  admin: Player, leagueId: string, a: Player[], b: Player[], score: [number, number],
  vote: (target: Player) => number, goals: object[] = [], hoursAgo = 2,
) {
  const id = await makeMatch(admin, leagueId, { p_starts_at: inHours(-hoursAgo) });
  await ok(saveResultOf(admin, id, a, b, score, goals));
  for (const v of [...a, ...b]) await ok(ballot(v, id, [...a, ...b], vote));
  return id;
}
const saveResultOf = async (...args: Parameters<typeof saveResult>) => saveResult(...args);
