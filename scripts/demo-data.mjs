/**
 * Riempie lo stack Supabase LOCALE con una lega verosimile, per guardare l'app da piena.
 * Passa dalle stesse funzioni dell'app; il database si tocca direttamente solo per spostare le date nel passato.
 *
 *   npm run db:start && npm run demo
 *   accesso: demo@test.local / calcetto-123
 */
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import pg from 'pg';

const URL = 'http://127.0.0.1:54321';
const KEY = 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH'; // chiave pubblica standard dello stack locale
const PASSWORD = 'calcetto-123';
const db = new pg.Pool({ connectionString: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres', max: 2 });

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const gauss = () => rnd() + rnd() + rnd() + rnd() - 2;
const pick = (a) => a[Math.floor(rnd() * a.length)];
const ok = async (p) => {
  const { data, error } = await p;
  if (error) throw new Error(`${error.hint ?? error.code}: ${error.message}`);
  return data;
};

// nome, soprannome, ruolo, secondo, livello, propensione al gol, dati della carta (tutti facoltativi, come nell'app)
const SQUAD = [
  ['Alessio Conti', 'Alessio', 'CEN', 'ATT', 7.1, 2, { birth_date: '1998-05-04', tag: 'ALE', foot: 'right' }],
  ['Bruno Ferri', 'Muro', 'POR', null, 7.4, 0.1, { birth_date: '1991-11-20' }],
  ['Claudio Riva', 'Claudio', 'DIF', null, 6.6, 0.4, {}],
  ['Davide Sala', 'Il Diez', 'ATT', 'CEN', 7.8, 4, { birth_date: '2000-02-10', tag: 'D10', foot: 'left' }],
  ['Enrico Villa', 'Chicco', 'ATT', null, 6.9, 5, { foot: 'right' }],
  ['Fabio Neri', 'Fabio', 'DIF', 'CEN', 6.2, 0.5, { birth_date: '1987-08-01' }],
  ['Giorgio Leoni', 'Giorgione', 'DIF', 'POR', 6.7, 0.6, { tag: 'GIO' }],
  ['Ivan Greco', 'Ivan', 'CEN', null, 6.5, 1.5, {}],
  ['Luca Marini', 'Lupo', 'JOL', null, 7.0, 1.8, { birth_date: '1995-01-15', foot: 'both' }],
  ['Matteo Bassi', 'Teo', 'ATT', 'JOL', 6.0, 2.5, {}],
  ['Nicola Rossetti', 'Nico', 'CEN', 'DIF', 6.8, 1, { birth_date: '1999-09-30', foot: 'right' }],
];

const players = [];
for (const [full_name, nickname, primary_role, secondary_role, level, scoring, extra] of SQUAD) {
  const api = createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const email = players.length ? `${nickname.toLowerCase().replace(/\W/g, '')}-${randomUUID().slice(0, 6)}@test.local` : 'demo@test.local';
  if (!players.length) await db.query('delete from public.leagues where id in (select league_id from public.league_members m join auth.users u on u.id = m.user_id where u.email = $1)', [email]).then(() => db.query('delete from auth.users where email = $1', [email]));
  const { user } = await ok(api.auth.signUp({ email, password: PASSWORD, options: { data: { full_name } } }));
  await ok(api.from('profiles').update({ nickname, primary_role, secondary_role, ...extra }).eq('id', user.id));
  players.push({ api, userId: user.id, name: nickname, role: primary_role, alt: secondary_role, level, scoring });
}
const admin = players[0];
const league = await ok(admin.api.rpc('create_league', { p_name: 'Giovedì alle 9', p_season_name: '2025/26' }));
const { invite_code } = await ok(admin.api.from('leagues').select().eq('id', league).single());
for (const p of players.slice(1)) await ok(p.api.rpc('join_league', { p_code: invite_code }));
const members = await ok(admin.api.from('members_view').select().eq('league_id', league));
for (const p of players) p.id = members.find((m) => m.user_id === p.userId).id;
await ok(admin.api.rpc('set_member_role', { p_member: players[3].id, p_role: 'organizer' }));
await ok(admin.api.rpc('set_member_role', { p_member: players[1].id, p_role: 'vice' }));
// il numero di maglia: qualcuno non l'ha ancora scelto
for (const [i, n] of [8, 1, 4, 10, 9, 3, 5, 6].entries()) await ok(players[i].api.rpc('set_shirt_number', { p_member: players[i].id, p_number: n }));
const guest = await ok(admin.api.rpc('save_guest', { p_league: league, p_member: null, p_name: 'Zio Franco', p_role: 'POR' }));
const everyone = [...players, { id: guest, name: 'Zio Franco', role: 'POR', level: 6.1, scoring: 0.1, guest: true }];

const RIVALS = ['Bar Sport', 'Real Collina', 'Atletico Mai'];
const daysAgo = (d, h = 21) => { const t = new Date(Date.now() - d * 864e5); t.setHours(h, 0, 0, 0); return t.toISOString(); };

async function newMatch(startsAt, venue, extra = {}) {
  const id = randomUUID();
  const past = new Date(startsAt) < new Date();
  await ok(admin.api.rpc('create_match', { p_id: id, p_league: league, p_starts_at: past ? new Date(Date.now() - 36e5).toISOString() : startsAt, p_duration: 60, p_venue: venue, p_address: 'Via dello Sport 12', p_max_players: 10, p_notes: null, ...extra }));
  if (past) await db.query('update public.matches set starts_at = $1 where id = $2', [startsAt, id]);
  return id;
}

/** Fra di noi, divisi in due squadre. Con `away` siamo tutti dalla stessa parte: degli avversari si sa solo quanti gol hanno fatto. */
async function play(id, playedAt, { abstain = [], away = false } = {}) {
  const ten = [...everyone].sort((a, b) => (a.guest ? 0.35 : 0) - (b.guest ? 0.35 : 0) + gauss() * 0.4).slice(0, 10);
  if (!ten.includes(admin)) ten[9] = admin;
  const keepers = ten.filter((p) => p.role === 'POR');
  const rest = ten.filter((p) => p.role !== 'POR').sort(() => rnd() - 0.5);
  const teams = { A: away ? keepers : [keepers[0]].filter(Boolean), B: away ? [] : [keepers[1]].filter(Boolean) };
  for (const p of rest) (away || teams.A.length <= teams.B.length ? teams.A : teams.B).push(p);
  const force = (t) => (t.length ? t.reduce((s, p) => s + p.level, 0) / t.length : 6.7);
  const n = { A: Math.max(1, Math.round(5 + (force(teams.A) - force(teams.B)) * 3 + gauss() * 2)), B: Math.max(0, Math.round(5 + (force(teams.B) - force(teams.A)) * 3 + gauss() * 2)) };
  const goals = [];
  for (const side of away ? ['A'] : ['A', 'B']) {
    for (let i = 0; i < n[side]; i++) {
      const bag = teams[side].flatMap((p) => Array(Math.ceil(p.scoring * 10)).fill(p));
      const scorer = pick(bag);
      const mate = pick(teams[side].filter((p) => p !== scorer));
      goals.push({ team: side, scorer_id: scorer.id, assist_id: rnd() < 0.65 ? mate.id : null, own_goal: false, k: rnd() });
    }
  }
  goals.sort((a, b) => a.k - b.k);
  const { version } = await ok(admin.api.from('matches').select('version').eq('id', id).single());
  // contro gli avversari capita un assist senza un marcatore fra i nostri: un autogol loro, per esempio
  const gift = away ? goals.findIndex((g) => !g.assist_id) : -1;
  if (gift >= 0) goals.splice(gift, 1);
  const helper = gift >= 0 ? teams.A.find((p) => p !== admin) : undefined;
  await ok(admin.api.rpc('save_result', {
    p_match: id, p_version: version, p_request: randomUUID(), p_score_a: n.A, p_score_b: n.B,
    // ogni tanto qualcuno gioca nel suo secondo ruolo
    p_lineup: ['A', 'B'].flatMap((t) => teams[t].map((p) => ({ member_id: p.id, team: t, role: p.alt && rnd() < 0.3 ? p.alt : p.role, extra_assists: p === helper ? 1 : 0 }))),
    p_goals: goals.map(({ k: _k, ...g }) => g),
  }));
  const day = Object.fromEntries(ten.map((p) => [p.id, p.level + gauss() * 0.9 + goals.filter((g) => g.scorer_id === p.id).length * 0.12]));
  await Promise.all(ten.filter((p) => p.api && !abstain.includes(p)).map((voter) => ok(voter.api.rpc('submit_ballot', {
    p_match: id, p_request: randomUUID(), p_visibility: 'admins',
    p_votes: ten.filter((p) => p !== voter).map((p) => ({ member_id: p.id, score: Math.min(10, Math.max(4, Math.round((day[p.id] + gauss() * 0.5) * 2) / 2)) })),
  }))));
  await db.query('update public.matches set voting_closed_at = $1 where id = $2 and status = $3', [new Date(new Date(playedAt).getTime() + 864e5).toISOString(), id, 'closed']);
}

const venues = ['Centro Sportivo Parri', 'Campo San Luigi'];
for (let i = 0; i < 9; i++) { const at = daysAgo(260 - i * 9); await play(await newMatch(at, venues[i % 5 === 4 ? 1 : 0]), at); }
const old = await ok(admin.api.from('seasons').select().eq('league_id', league).single());
await ok(admin.api.rpc('close_season', { p_season: old.id, p_new_name: '2026/27' }));
await db.query("update public.seasons set started_at = now() - interval '265 days', ended_at = now() - interval '150 days' where id = $1", [old.id]);
await db.query("update public.seasons set started_at = now() - interval '100 days' where league_id = $1 and status = 'active'", [league]);
for (let i = 0; i < 9; i++) { const at = daysAgo(87 - i * 10); const away = i % 3 !== 1; await play(await newMatch(at, venues[i % 4 === 3 ? 1 : 0], { p_fee_cents: 600, ...(away && { p_max_players: 14, p_opponent: RIVALS[i % 3 ? 1 : 0] }) }), at, { away }); }
// quasi tutti hanno pagato: restano due o tre conti in sospeso
await db.query(`update public.match_participants p set paid_at = m.starts_at from public.matches m
  where m.id = p.match_id and m.league_id = $1 and m.fee_cents is not null and p.member_id <> all ($2)`, [league, [players[9].id, players[4].id]]);

// una partita annullata, una con le pagelle ancora aperte, due in programma
const called = await newMatch(daysAgo(17), venues[1]);
await ok(admin.api.rpc('cancel_match', { p_match: called, p_reason: 'Campo allagato' }));
const openAt = daysAgo(1);
await play(await newMatch(openAt, venues[0], { p_fee_cents: 650, p_max_players: 14, p_opponent: RIVALS[2] }), openAt, { away: true, abstain: [admin, players[4], players[9]] });
const next = await newMatch(daysAgo(-3), venues[0], { p_repeat_weeks: 1, p_fee_cents: 600, p_max_players: 14, p_opponent: RIVALS[0], p_notes: 'Chi ha le pettorine le porti.' });
const answers = ['going', 'going', 'going', 'maybe', 'going', 'going', 'out', 'going', 'going', 'going'];
for (let i = 1; i < players.length; i++) await ok(players[i].api.rpc('respond_to_match', { p_match: next, p_response: answers[i - 1] }));

console.log(`Lega pronta. Accedi con demo@test.local / ${PASSWORD}, codice d'invito ${invite_code}`);
await db.end();
