/**
 * Giro completo con l'interfaccia vera contro lo stack Supabase locale.
 * Due persone in due browser separati; altre due rispondono dalle stesse API dell'app.
 *
 *   npm run db:start && npm run test:e2e
 *
 * Gira sulla versione web dell'app: stesse schermate e stessa logica, ma non sostituisce la prova su telefono
 * per notifiche push, fotocamera, condivisione e gesti di sistema.
 */
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import pg from 'pg';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT ?? 'playwright');
const API = 'http://127.0.0.1:54321';
const KEY = 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH'; // chiave pubblica standard dello stack locale
const MAIL = 'http://127.0.0.1:54324';
const DIST = 'dist/e2e';
const SHOTS = process.env.SHOTS;
const PASSWORD = 'calcetto-123';
// la lettera davanti: finisce negli indirizzi email, e sei cifre di fila sembrerebbero il codice da leggere nel messaggio
const run = `e${randomUUID().slice(0, 5)}`;
const db = new pg.Pool({ connectionString: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres', max: 2 });
const row = async (q, a) => (await db.query(q, a)).rows[0];

if (!process.env.SKIP_BUILD || !existsSync(DIST)) {
  console.log('Compilo la versione web…');
  execFileSync('npx', ['expo', 'export', '-p', 'web', '--output-dir', DIST], { stdio: 'inherit', env: { ...process.env, EXPO_PUBLIC_SUPABASE_URL: API, EXPO_PUBLIC_SUPABASE_KEY: KEY } });
}
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.ttf': 'font/ttf', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.css': 'text/css' };
const server = createServer((req, res) => {
  const path = join(DIST, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  const file = path.startsWith(DIST) && existsSync(path) && statSync(path).isFile() ? path : join(DIST, 'index.html');
  // i file con l'impronta nel nome non cambiano: il browser li tiene, e riaprire l'app costa molto meno
  const keep = path.startsWith(join(DIST, '_expo')) ? { 'cache-control': 'max-age=31536000, immutable' } : {};
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', ...keep }).end(readFileSync(file));
}).listen(0);
const BASE = `http://localhost:${server.address().port}`;

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL });
const problems = [];
let steps = 0;
let last = Date.now();
const step = async (name, fn) => {
  try {
    await fn();
  } catch (e) {
    for (const [who, p] of Object.entries(pages)) await p.screenshot({ path: join(DIST, `errore-${who}.png`) }).catch(() => {});
    console.error(`\nFALLITO: ${name}\n${e.message}`);
    process.exit(1);
  }
  steps++;
  console.log(`ok  ${name} (${Date.now() - last} ms)`);
  last = Date.now();
};
const must = (cond, message) => { if (!cond) throw new Error(message); };
const until = async (fn, message) => {
  for (let i = 0; i < 40; i++) {
    if (await fn()) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(message);
};
const pages = {};

async function person(name) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'it-IT', reducedMotion: 'reduce', permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await context.newPage();
  page.setDefaultTimeout(12_000);
  page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
  const dialogs = [];
  page.on('dialog', (d) => { dialogs.push(d.message()); void d.accept(); });
  pages[name] = page;
  const t = (id) => page.getByTestId(id).filter({ visible: true }).last();
  return {
    page, context, name, dialogs, email: `${name.toLowerCase()}-${run}@test.local`, t,
    tap: (id) => t(id).click(),
    type: (id, v) => t(id).fill(v),
    see: (text) => page.getByText(text).filter({ visible: true }).first().waitFor(),
    go: (path) => page.goto(BASE + path),
    shot: async (n) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: join(SHOTS, `${n}.png`) }); } },
  };
}
const quiet = async (u, text) => must((await u.page.getByText(text).filter({ visible: true }).count()) === 0, `non dovrebbe comparire: ${text}`);

async function signUp(u, role) {
  await u.tap('to-sign-up');
  await u.type('name', `${u.name} Rossi`);
  await u.type('email', u.email);
  await u.type('password', PASSWORD);
  await u.shot('registrazione');
  await u.tap('submit');
  await u.type('nickname', u.name);
  must((await u.page.getByTestId('birth').count()) === 0, 'al primo accesso si chiede troppo');
  await u.shot('onboarding-breve');
  await u.tap('more-details');
  await u.type('birth', '04051998'); // le barre le mette il modulo
  await u.tap(`role-${role}`);
  await u.shot('onboarding');
  await u.tap('save-profile');
}

const anna = await person('Anna');
const beppe = await person('Beppe');
let code, leagueId, matchId;
const others = [];

await step('Anna si registra e crea la sua carta', async () => {
  await anna.go('/');
  await anna.t('to-sign-up').waitFor();
  await anna.shot('benvenuto');
  await signUp(anna, 'CEN');
  await anna.t('create').waitFor();
  await anna.shot('inizio');
});

await step('Anna crea la lega e riceve il codice', async () => {
  await anna.tap('create');
  await anna.type('league-name', `Lega ${run}`);
  await anna.tap('submit');
  code = (await anna.t('invite-code').textContent()).replace('-', '');
  must(/^[A-Z0-9]{8}$/.test(code), `codice strano: ${code}`);
  leagueId = (await row('select id from leagues where invite_code = $1', [code])).id;
  must(!(await row('select porcobaleno p from leagues where id = $1', [leagueId])).p, 'il Porcobaleno doveva nascere spento');
  await db.query('update leagues set porcobaleno = true where id = $1', [leagueId]);
});

await step('Beppe apre il link d\'invito senza account e finisce nella lega giusta', async () => {
  await beppe.go(`/join/${code}`);
  await beppe.see(/invito è salvato/);
  await signUp(beppe, 'POR');
  await beppe.see(`Lega ${run}`);
  await beppe.shot('invito');
  await beppe.tap('submit');
  await beppe.t('switch-league').waitFor();
  must((await row('select count(*)::int n from league_members where league_id = $1', [leagueId])).n === 2, 'Beppe non è membro');
});

await step('Carla e Dino entrano dal codice', async () => {
  await Promise.all(['Carla', 'Dino'].map(async (name, i) => {
    const api = createClient(API, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await api.auth.signUp({ email: `${name.toLowerCase()}-${run}@test.local`, password: PASSWORD, options: { data: { full_name: name } } });
    if (error) throw error;
    await api.from('profiles').update({ nickname: name, primary_role: i ? 'ATT' : 'DIF' }).eq('id', data.user.id);
    const joined = await api.rpc('join_league', { p_code: code });
    if (joined.error) throw joined.error;
    others.push({ name, api, id: (await row('select id from league_members where user_id = $1', [data.user.id])).id });
  }));
});

await step('Anna convoca una partita già iniziata; Beppe la vede comparire senza ricaricare', async () => {
  await anna.go('/match/new');
  const d = new Date(Date.now() - 10 * 60_000);
  const pad = (n) => String(n).padStart(2, '0');
  await anna.type('when', `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`);
  await anna.type('venue', 'Campo Prova');
  await anna.t('past-date').waitFor();
  await anna.tap('submit');
  await anna.see('Partita registrata'); // niente "Convocazione inviata": per una partita passata non parte nessun avviso
  await anna.t('rsvp-going').waitFor();
  matchId = (await row('select id from matches where league_id = $1', [leagueId])).id;
  await beppe.t('next-match').waitFor();
});

await step('Beppe risponde offline: la risposta parte da sola al ritorno della rete', async () => {
  await beppe.context.setOffline(true);
  await beppe.tap('rsvp-going');
  await beppe.see(/parte appena torni online/);
  must(!(await row('select 1 from match_participants where match_id = $1', [matchId])), 'non doveva essere arrivata');
  await beppe.context.setOffline(false);
  await anna.see(/1 confermato/);
  const r = await row('select response from match_participants where match_id = $1', [matchId]);
  must(r.response === 'going', 'risposta persa');
});

await step('Anna risponde per sé e per gli altri, e aggiunge un ospite', async () => {
  await anna.tap('rsvp-going');
  await anna.tap('open-roster');
  // due tocchi uno dopo l'altro, senza aspettare: non se ne deve perdere nessuno
  await anna.tap('set-going-Carla');
  await anna.tap('set-going-Dino');
  await until(async () => (await row("select count(*)::int n from match_participants where match_id = $1 and response = 'going'", [matchId])).n === 4, 'risposte perse');
  await anna.go('/league/member');
  await anna.type('guest-name', 'Zio');
  await anna.tap('role-ATT');
  await anna.tap('save-guest');
  await anna.go(`/match/${matchId}/roster`);
  await anna.tap('set-going-Zio');
  await anna.go(`/match/${matchId}`);
  await anna.see(/5 confermati, siete giusti/);
});

await step('Formazione: ognuno nel suo ruolo da solo, poi si cambia modulo e si scambiano due posizioni; Beppe la vede', async () => {
  // prima ancora di toccarla, in convocazione il portiere e' in porta
  await anna.page.getByLabel(/Modulo .*Beppe, portiere/).first().waitFor();
  await anna.tap('open-teams');
  await anna.shot('formazione-semplice');
  await anna.tap('formation');
  const at = (n) => anna.t(`on-${n}`).getAttribute('aria-label');
  must(/portiere/.test(await at('Beppe')) && /difensore/.test(await at('Carla')) && /attaccante/.test(await at('Dino')), 'ruoli sbagliati');
  await anna.tap('chip-2-2');
  await anna.tap('on-Dino');
  await anna.shot('formazione');
  await anna.tap('on-Carla');
  must(/difensore/.test(await at('Dino')) && /attaccante/.test(await at('Carla')), 'scambio non riuscito');
  await anna.tap('save-teams');
  await anna.see('Formazione pubblicata');
  await beppe.go(`/match/${matchId}`);
  await beppe.page.getByLabel(/Modulo 2-2.*Dino, difensore/).first().waitFor();
  const saved = (await db.query('select p.spot, m.formation from match_participants p join matches m on m.id = p.match_id where match_id = $1 and team = $2 order by spot', [matchId, 'A'])).rows;
  must(saved.map((r) => r.spot).join() === '0,1,2,3,4' && saved[0].formation === '2-2', JSON.stringify(saved));
});

await step('Un confermato arrivato dopo la formazione viene fatto notare prima di pubblicare', async () => {
  await anna.go('/league/member');
  await anna.type('guest-name', 'Pino');
  await anna.tap('save-guest');
  await anna.go(`/match/${matchId}/roster`);
  await anna.tap('set-going-Pino');
  await until(async () => (await row("select count(*)::int n from match_participants where match_id = $1 and response = 'going'", [matchId])).n === 6, 'Pino non risulta');
  await anna.go(`/match/${matchId}/result`);
  await anna.see('Pino non è in formazione');
  await anna.shot('senza-squadra');
});

await step('Risultato: gol, assist, autogol; la bozza sopravvive alla chiusura dell\'app e a una modifica della partita', async () => {
  // questa volta Beppe e Carla hanno giocato con gli avversari
  await anna.page.getByText('Chi ha giocato', { exact: true }).click();
  for (const n of ['Beppe', 'Carla']) { await anna.tap(`on-${n}`); await anna.tap('to-others'); }
  await anna.tap('to-goals');
  await anna.tap('goal-Dino');
  await anna.shot('assist');
  await anna.tap('assist-Anna');
  await anna.tap('goal-Dino');
  await anna.tap('assist-none');
  await anna.tap('goal-Carla');
  await anna.tap('assist-Beppe');
  await anna.tap('own-goal');
  await anna.tap('goal-Beppe');
  await db.query("update matches set notes = 'Portate le pettorine' where id = $1", [matchId]); // la versione cambia, il risultato no
  await anna.page.reload();
  await anna.t('score-A').waitFor();
  must((await anna.t('score-A').textContent()) === '3' && (await anna.t('score-B').textContent()) === '1', 'bozza persa');
  await anna.tap('save-result');
  must(/Noi 3 - 1 Avversari/.test(anna.dialogs.at(-1)) && /Pino/.test(anna.dialogs.at(-1)), `conferma senza risultato o senza Pino: ${anna.dialogs.at(-1)}`);
  await anna.t('go-vote').waitFor();
  const m = await row('select score_a, score_b, status from matches where id = $1', [matchId]);
  must(m.score_a === 3 && m.score_b === 1 && m.status === 'voting', JSON.stringify(m));
});

/** Preme un pulsante che crea un'immagine da mandare nel gruppo. */
async function image(u, button, name) {
  await u.t(button).waitFor();
  const [download] = await Promise.all([u.page.waitForEvent('download'), u.tap(button)]);
  must(/\.png$/.test(download.suggestedFilename()), 'immagine non creata');
  if (SHOTS) await download.saveAs(join(SHOTS, `${name}.png`));
}

/** Tocca la barra nel punto del voto: 4 a sinistra, 10 a destra. */
async function rate(u, name, score) {
  const rail = u.t(`rail-${name}`);
  await rail.scrollIntoViewIfNeeded();
  const b = await rail.boundingBox();
  await u.page.mouse.click(b.x + 12 + ((score - 4) / 6) * (b.width - 24), b.y + b.height / 2);
}

await step('Beppe vota: niente voto a se stesso, bozza salvata, un solo invio', async () => {
  // finita la partita le pagelle stanno in cima alla Home
  await beppe.go('/home');
  await beppe.see(/aspettano il tuo voto/);
  await beppe.shot('home-pagelle');
  await beppe.tap('todo-vote');
  await beppe.t('rail-Anna').waitFor();
  must((await beppe.page.getByTestId('rail-Beppe').count()) === 0, 'può votare se stesso');
  await rate(beppe, 'Anna', 7.5);
  await rate(beppe, 'Carla', 6);
  await beppe.page.waitForTimeout(150);
  await beppe.page.reload();
  await beppe.see('Mancano 2 voti');
  must(/solo gli admin/.test(await beppe.t('vote-promise').textContent()), 'non dice chi vedrà i voti');
  await beppe.shot('votazione');
  await rate(beppe, 'Dino', 8);
  await rate(beppe, 'Zio', 5.5);
  await beppe.tap('send-votes');
  await beppe.see('Voti inviati');
  // fatta la sua parte puo' ricordarlo agli altri, con i nomi giusti
  await beppe.tap('share-reminder');
  await until(async () => /Mancano Anna, Carla e Dino\.$/.test(await beppe.page.evaluate(() => navigator.clipboard.readText())), 'il promemoria non dice chi manca');
  await beppe.go('/home');
  await beppe.see(/Per le pagelle mancano/);
  must((await beppe.t('todo-vote').count()) === 0, 'la Home chiede ancora di votare');
  await beppe.shot('home-votato');
  await beppe.go(`/match/${matchId}/vote`);
  await beppe.see('Hai già votato');
  const v = (await db.query('select target_id, score from votes where match_id = $1 order by score', [matchId])).rows.map((r) => Number(r.score));
  must(JSON.stringify(v) === '[5.5,6,7.5,8]', JSON.stringify(v));
});

await step('A votazione aperta nessuna media è visibile', async () => {
  await anna.go(`/match/${matchId}`);
  await anna.see(/Hanno votato 1 su 4/);
  await quiet(anna, 'Rivedi la tua');
  must((await row('select count(*)::int n from match_ratings where match_id = $1', [matchId])).n === 0, 'medie già calcolate');
});

await step('Finché la votazione è aperta Beppe può correggere i suoi voti', async () => {
  const scores = async () => (await db.query('select score from votes where match_id = $1 order by score', [matchId])).rows.map((r) => Number(r.score)).join();
  await beppe.go(`/match/${matchId}`);
  await beppe.tap('edit-votes');
  await beppe.see('Hai già votato');
  await beppe.tap('edit-votes');
  await beppe.see('Invia i nuovi voti'); // si riparte dai voti mandati
  await rate(beppe, 'Zio', 5);
  await beppe.tap('send-votes');
  await beppe.see('Voti aggiornati');
  await until(async () => (await scores()) === '5,6,7.5,8', `voti non aggiornati: ${await scores()}`);
});

await step('Anna vota offline; con l\'ultima scheda le pagelle escono da sole per tutti', async () => {
  const targets = (await db.query('select member_id from match_participants where match_id = $1 and played', [matchId])).rows.map((r) => r.member_id);
  for (const o of others) {
    const { error } = await o.api.rpc('submit_ballot', { p_match: matchId, p_request: randomUUID(), p_votes: targets.filter((x) => x !== o.id).map((member_id) => ({ member_id, score: 7 })) });
    if (error) throw error;
  }
  await anna.tap('go-vote');
  for (const [n, v] of [['Beppe', 6.5], ['Carla', 7], ['Dino', 9], ['Zio', 6]]) await rate(anna, n, v);
  await beppe.go(`/match/${matchId}`);
  await beppe.see(/Hanno votato 3 su 4/);
  await anna.context.setOffline(true);
  await anna.tap('send-votes');
  await anna.see('Voti pronti');
  await anna.context.setOffline(false);
  await beppe.t('pagella-Dino').waitFor();
  const r = await row('select r.rating, r.is_mvp from match_ratings r join members_view v on v.id = r.member_id where match_id = $1 and v.name = $2', [matchId, 'Dino']);
  must(Number(r.rating) === 8 && r.is_mvp, JSON.stringify(r)); // Beppe 8, Carla 7, Anna 9
  must(/8,00/.test(await beppe.t('pagella-Dino').textContent()), 'media sbagliata a schermo');
  const low = await row("select string_agg(v.name, ',') n from (select member_id, rank() over (order by rating) p from match_ratings where match_id = $1 and rating is not null) r join members_view v on v.id = r.member_id where p = 1", [matchId]);
  for (const name of low.n.split(',')) must((await beppe.t(`pagella-${name}`).getAttribute('aria-label')).includes('Porcobaleno'), `${name} senza bandierina`);
  await beppe.shot('pagelle');
});

await step('La carta di Beppe si aggiorna con il suo Overall', async () => {
  await beppe.go(`/match/${matchId}/reveal`);
  await beppe.t('all-ratings').waitFor();
  await beppe.see('6,83'); // 6,5 + 7 + 7
  await beppe.t('xp').waitFor();
  await beppe.see('Voto 6,83 (livello 6)'); // si parte da 60
  must((await row('select r.overall_after::float8 n from match_ratings r join members_view v on v.id = r.member_id where match_id = $1 and v.name = $2', [matchId, 'Beppe'])).n > 60, 'Beppe non sale');
  await beppe.shot('rivelazione');
});

await step('Anna, che amministra, legge chi ha dato quale voto; Beppe no', async () => {
  await anna.go(`/match/${matchId}`);
  await anna.tap('open-votes');
  const dino = await anna.t('votes-Dino').textContent();
  must(/Anna9,0(?!0)/.test(dino) && /Beppe8,0(?!0)/.test(dino) && /Carla7,0(?!0)/.test(dino) && /media 8,00/.test(dino), `voti sbagliati: ${dino}`);
  await quiet(anna, 'Manca qualche scheda');
  await anna.shot('voti-ricevuti');
  await anna.page.getByText('Voti dati', { exact: true }).click();
  must(/Dino8,0/.test(await anna.t('votes-Beppe').textContent()), 'voti dati sbagliati');
  await anna.page.waitForTimeout(1800);
  must(!(await anna.page.evaluate(() => JSON.stringify(localStorage))).includes('"votes","'), 'voti nominativi salvati sul telefono');
  await beppe.go(`/match/${matchId}`);
  await beppe.t('pagella-Dino').waitFor();
  must((await beppe.t('open-votes').count()) === 0, 'Beppe vede la voce dei voti');
  await beppe.go(`/match/${matchId}/votes`);
  await beppe.see('Voti riservati');
});

await step('Anna nomina Beppe vice dal suo profilo, e rende palesi i voti: resta scritto nel registro', async () => {
  const { id } = await row("select id from members_view where league_id = $1 and name = 'Beppe'", [leagueId]);
  await anna.go(`/player/${id}`);
  await anna.tap('manage-player');
  await anna.shot('ruoli');
  await anna.tap('role-vice');
  await anna.see('Ruolo aggiornato');
  must((await row('select role from league_members where id = $1', [id])).role === 'vice', 'ruolo non salvato');
  await beppe.go('/league');
  await beppe.t('go-seasons').waitFor();
  must((await beppe.t('go-rules').count()) === 0 && (await beppe.t('open-delete-league').count()) === 0, 'il vice vede regole o eliminazione');
  await beppe.tap('member-Carla');
  await beppe.see('I ruoli li decidono gli admin');
  await beppe.t('remove-member').waitFor();
  await anna.go('/league');
  await anna.shot('gestione-lega');
  await anna.tap('go-rules');
  await anna.tap('more-rules');
  await anna.page.getByText('Palesi', { exact: true }).click();
  await anna.shot('regola-voti');
  await anna.tap('save-rules');
  await anna.see('Regole salvate');
  must((await row('select vote_visibility v from leagues where id = $1', [leagueId])).v === 'everyone', 'regola non salvata');
  await anna.go('/league/log');
  await anna.see('Voti palesi dalle prossime partite');
  await anna.see('Beppe ora è vice admin');
});

await step('Due correzioni insieme: la seconda viene fermata, non sovrascrive', async () => {
  await db.query("update league_members set role = 'organizer' from profiles p where p.id = user_id and league_id = $1 and p.nickname = 'Beppe'", [leagueId]);
  await Promise.all([anna.go(`/match/${matchId}/result`), beppe.go(`/match/${matchId}/result`)]);
  await Promise.all([anna.t('unknown-B').waitFor(), beppe.t('unknown-A').waitFor()]);
  await anna.tap('unknown-B');
  await beppe.context.setOffline(true); // Beppe non riceve l'aggiornamento dal vivo
  await anna.tap('save-result');
  await anna.see('Risultato corretto');
  await beppe.tap('unknown-A');
  await beppe.context.setOffline(false);
  await beppe.tap('save-result');
  await beppe.see(/cambiat|modificat/);
  const m = await row('select score_a, score_b, status from matches where id = $1', [matchId]);
  must(m.score_a === 3 && m.score_b === 2 && m.status === 'closed', JSON.stringify(m));
});

await step('Quota: Anna segna chi ha pagato, Beppe lo vede, i conti tornano; la locandina va nel gruppo', async () => {
  await beppe.go(`/match/${matchId}`);
  await image(beppe, 'share-poster', 'locandina');
  await anna.go(`/match/${matchId}`);
  await anna.tap('go-fee');
  await anna.type('fee', 'sei');
  must(await anna.t('save-fee').isDisabled(), 'un importo sbagliato non si salva');
  await anna.type('fee', '6,5');
  await anna.tap('save-fee');
  await anna.tap('paid-Beppe');
  await anna.shot('quote');
  await beppe.see(/Hai pagato, pagata da 1 su/i); // arriva dal vivo
  const players = (await row('select count(*)::int n from match_participants where match_id = $1 and played', [matchId])).n;
  await anna.tap('go-debts');
  await anna.see(new RegExp(`Mancano ${String((players - 1) * 6.5).replace('.', ',')}`));
  await quiet(anna, 'Beppe');
  await anna.tap('debt-Dino'); // la conferma si accetta da sola
  await until(async () => (await row('select count(*)::int n from match_participants where match_id = $1 and paid_at is not null', [matchId])).n === 2, 'il conto di Dino non risulta saldato');
  await anna.shot('conti');
});

await step('Classifiche, profilo, carta, confronto, registro, stagioni si aprono con i dati giusti', async () => {
  await anna.go('/rankings');
  await anna.page.getByText('Gol', { exact: true }).filter({ visible: true }).first().click();
  await anna.see('Dino');
  const { id } = others.find((o) => o.name === 'Dino');
  await anna.go(`/player/${id}`);
  await anna.see('Overall provvisorio');
  await anna.go(`/player/${id}/card`);
  await anna.t('share-card').waitFor();
  await image(anna, 'share-card', 'carta-condivisa');
  await anna.go('/league/log');
  await anna.see('Risultato corretto da 3-1 a 3-2');
  await anna.go('/league/seasons');
  await anna.tap('close-season');
  await anna.see(/Stagione 20/);
  must((await row("select count(*)::int n from seasons where league_id = $1 and status = 'archived'", [leagueId])).n === 1, 'stagione non archiviata');
  await anna.go('/home');
  await anna.tap('open-recap');
  await anna.t('slide-team').waitFor();
  await anna.tap('recap-next');
  await anna.t('slide-you').waitFor();
  await anna.tap('recap-back');
  await anna.t('slide-team').waitFor();
  for (let i = 0; i < 6 && !(await anna.t('slide-awards').count()); i++) await anna.tap('recap-next');
  await anna.shot('riassunto');
  await image(anna, 'share-season', 'stagione-condivisa');
  await anna.tap('close');
  await anna.t('open-recap').waitFor();
  await anna.go('/rankings');
  await anna.tap('hall');
  must(/Dino.*2/.test(await anna.t('record-goals').textContent()), 'record dei gol sbagliato');
  await anna.shot('bacheca');
});

await step('Anna cambia immagine e stile della sua carta, e gli altri la vedono', async () => {
  const mine = await row("select m.id, m.user_id from league_members m join profiles p on p.id = m.user_id where m.league_id = $1 and m.role = 'admin' limit 1", [leagueId]);
  await anna.go(`/player/${mine.id}/card`);
  const [chooser] = await Promise.all([anna.page.waitForEvent('filechooser'), anna.tap('edit-card').then(() => anna.tap('pick-image'))]);
  await chooser.setFiles('assets/icon.png');
  await anna.see('Cambia immagine');
  await anna.tap('style-club');
  await anna.shot('stile-carta');
  await anna.tap('save-profile');
  await anna.see('Profilo aggiornato');
  const { avatar_path: first, card_style } = await row('select avatar_path, card_style from profiles where id = $1', [mine.user_id]);
  must(card_style === 'club', 'stile non salvato');
  must(first?.startsWith(`${mine.user_id}/`) && first.endsWith('.webp'), `foto non salvata: ${first}`);
  const { metadata } = await row('select metadata from storage.objects where name = $1', [first]);
  must(metadata.mimetype === 'image/webp' && metadata.cacheControl === 'max-age=604800', `foto salvata male: ${JSON.stringify(metadata)}`);
  await beppe.go(`/player/${mine.id}/card`);
  await beppe.page.locator('svg image').first().waitFor({ state: 'attached' });
  must((await beppe.t('edit-card').count()) === 0, 'la carta degli altri non si cambia');
  await anna.shot('carta-con-foto');
});

await step('Manca gente: Anna avvisa chi non ha risposto, una volta sola', async () => {
  await db.query("update league_members set role = 'organizer' where id = $1", [others[0].id]);
  const id = randomUUID();
  const { error } = await others[0].api.rpc('create_match', { p_id: id, p_league: leagueId, p_starts_at: new Date(Date.now() + 30 * 3600_000).toISOString(), p_duration: 60, p_venue: 'Campo Vuoto', p_address: null, p_max_players: 10, p_notes: null });
  if (error) throw error;
  await others[0].api.rpc('respond_to_match', { p_match: id, p_response: 'out' });
  await anna.go(`/match/${id}`);
  await anna.tap('call-substitutes');
  await anna.t('called').waitFor();
  await anna.shot('cerca-sostituti');
  must((await anna.t('call-substitutes').count()) === 0, 'si può insistere subito');
  const told = (await db.query("select m.id from notifications n join league_members m on m.user_id = n.user_id and m.league_id = n.league_id where n.match_id = $1 and n.kind = 'rsvp_reminder'", [id])).rows.map((r) => r.id);
  must(told.length > 0 && !told.includes(others[0].id), `avvisi sbagliati: ${told}`);
  await beppe.go('/notifications');
  await beppe.see('Mancano 5 giocatori');
  await db.query('delete from matches where id = $1', [id]);
});

await step('Due persone modificano la stessa partita: ognuna tiene quello che ha scritto', async () => {
  await anna.go('/match/new');
  await anna.type('venue', 'Campo Futuro');
  await anna.tap('submit');
  await anna.see('Convocazione inviata');
  const m = await row("select * from matches where league_id = $1 and venue = 'Campo Futuro'", [leagueId]);
  await anna.tap('edit');
  await anna.type('address', 'Via Nuova 1');
  const { error } = await others[0].api.rpc('update_match', { p_match: m.id, p_version: m.version, p_starts_at: m.starts_at, p_duration: 90, p_venue: 'Campo Nuovo', p_address: '', p_max_players: 12, p_notes: '' });
  if (error) throw error;
  await anna.see(/Qualcun altro ha modificato/);
  must((await anna.t('venue').inputValue()) === 'Campo Nuovo' && (await anna.t('address').inputValue()) === 'Via Nuova 1', 'campi persi');
  await anna.tap('submit');
  await anna.see('Partita modificata');
  const n = await row('select venue, address, duration_min, max_players from matches where id = $1', [m.id]);
  must(n.venue === 'Campo Nuovo' && n.address === 'Via Nuova 1' && n.duration_min === 90 && n.max_players === 12, JSON.stringify(n));
  await db.query('delete from matches where id = $1', [m.id]);
});

await step('Un ospite che si e\' gia\' iscritto si unisce al suo profilo', async () => {
  const guest = await row("select id from members_view where league_id = $1 and name = 'Pino'", [leagueId]);
  await db.query('delete from match_participants where member_id = $1', [guest.id]);
  await anna.go(`/league/member?id=${guest.id}`);
  await anna.tap('open-merge');
  await anna.tap('merge-Dino');
  await anna.see('Partite unite');
  must(!(await row('select 1 from league_members where id = $1', [guest.id])), 'ospite ancora presente');
  await anna.go('/league/log');
  await anna.see("L'ospite Pino è diventato Dino");
});

await step('Contro altri: durata scritta a mano, nessun giocatore avversario, poi la partita si corregge e si elimina', async () => {
  await anna.go('/match/new');
  const d = new Date(Date.now() - 3 * 3600_000);
  const pad = (n) => String(n).padStart(2, '0');
  await anna.type('when', `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`);
  await anna.type('venue', 'Campo Loro');
  await anna.type('duration', '5');
  must(await anna.t('submit').isDisabled(), 'cinque minuti non sono una partita');
  await anna.type('duration', '75');
  // il modulo parte dall'ultima partita in memoria: si sale finche' si arriva a 9, da dovunque si parta
  for (let i = 0; i < 6 && !(await anna.page.getByText('Si gioca 9 contro 9').filter({ visible: true }).count()); i++) await anna.tap('per-side');
  await anna.see('Si gioca 9 contro 9');
  await anna.type('opponent', 'Bar Sport');
  await anna.shot('nuova-partita');
  await anna.tap('submit');
  await anna.tap('record-result');
  for (const n of ['Anna', 'Dino']) await anna.tap(`add-${n}`);
  await anna.shot('chi-ha-giocato');
  await anna.tap('to-goals');
  await anna.tap('goal-Dino');
  await anna.tap('assist-Anna');
  await anna.tap('unknown-B');
  await anna.tap('save-result');
  await anna.t('edit').waitFor();
  const read = () => row("select id, duration_min, max_players, team_b_name, score_a, score_b, status, venue from matches where league_id = $1 and team_b_name = 'Bar Sport'", [leagueId]);
  const m = await read();
  must(m.duration_min === 75 && m.max_players === 18 && m.score_a === 1 && m.score_b === 1, JSON.stringify(m));
  await anna.tap('edit');
  await anna.type('venue', 'Campo Giusto');
  await anna.tap('submit');
  await anna.see('Partita modificata');
  must((await read()).venue === 'Campo Giusto', 'correzione persa');
  await anna.tap('edit');
  await anna.shot('elimina');
  await anna.tap('delete-match'); // la conferma si accetta da sola
  await anna.see('Partita eliminata');
  must(!(await read()), 'ancora presente');
  must(/Noi 1-1 Bar Sport/.test(anna.dialogs.at(-1)), 'la conferma non dice quale partita');
  await anna.go('/league/log');
  await anna.see(/Eliminata la partita .*finita 1-1/);
});

await step('Un ospite che non ha mai giocato si elimina dal suo profilo; chi ha giocato si può solo rimuovere', async () => {
  const idOf = async (n) => (await row('select id from members_view where league_id = $1 and name = $2', [leagueId, n]))?.id;
  await anna.go(`/player/${await idOf('Zio')}`);
  await anna.tap('manage-player');
  await anna.t('remove-member').waitFor();
  must((await anna.t('delete-guest').count()) === 0, 'si può eliminare chi ha giocato');
  await anna.go('/league/member');
  await anna.type('guest-name', 'Sbaglio');
  await anna.tap('save-guest');
  await until(() => idOf('Sbaglio'), 'ospite non creato');
  await anna.go(`/player/${await idOf('Sbaglio')}`);
  await anna.tap('manage-player');
  await anna.t('delete-guest').waitFor();
  await anna.shot('ospite');
  await anna.tap('delete-guest'); // la conferma si accetta da sola
  await anna.see('Ospite eliminato');
  must(!(await idOf('Sbaglio')), 'ancora presente');
  await anna.go('/players');
  await anna.t('player-Zio').waitFor();
  must((await anna.t('player-Sbaglio').count()) === 0, 'la carta è ancora fra i giocatori');
  await anna.go('/league/log');
  await anna.see(/Eliminato l'ospite Sbaglio/);
});

await step('Seconda lega: i dati non si mescolano', async () => {
  await anna.go('/league/new');
  await anna.type('league-name', `Altra ${run}`);
  await anna.tap('submit');
  await anna.t('invite-code').waitFor();
  await anna.go('/home');
  await anna.see(`Altra ${run}`);
  await anna.see('Nessuna partita in programma');
  await anna.tap('switch-league');
  await anna.tap(`league-Lega ${run}`);
  await anna.t('last-match').waitFor();
});

await step('Beppe recupera la password con il codice arrivato per email', async () => {
  await beppe.go('/settings/account');
  await beppe.tap('sign-out');
  await beppe.tap('to-sign-in');
  await beppe.page.getByText(/dimenticat/i).click();
  await beppe.see(/ti mandiamo un codice/);
  await beppe.type('email', beppe.email);
  await beppe.tap('submit');
  let otp;
  for (let i = 0; i < 40 && !otp; i++) {
    const list = await (await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:${beppe.email}`)}`)).json();
    if (list.messages?.length) otp = /\b\d{6}\b/.exec((await (await fetch(`${MAIL}/api/v1/message/${list.messages[0].ID}`)).json()).Text)?.[0];
    else await beppe.page.waitForTimeout(250);
  }
  must(otp, 'email non arrivata');
  await beppe.type('code', otp);
  await beppe.type('password', 'nuova-password-9');
  await beppe.tap('submit');
  await beppe.see('Password cambiata');
  const again = await createClient(API, KEY, { auth: { persistSession: false } }).auth.signInWithPassword({ email: beppe.email, password: 'nuova-password-9' });
  must(!again.error, 'la nuova password non funziona');
});

const pad = (n) => String(n).padStart(2, '0');
const field = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const mails = async (to) => (await (await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`)).json()).messages ?? [];
/** Il codice di 6 cifre dell'ultima email arrivata a un indirizzo, dopo quelle gia' viste. */
async function code6(to, seen = 0) {
  for (let i = 0; i < 40; i++) {
    const list = await mails(to);
    if (list.length > seen) return /\b\d{6}\b/.exec((await (await fetch(`${MAIL}/api/v1/message/${list[0].ID}`)).json()).Text)?.[0];
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`email non arrivata a ${to}`);
}

await step('Data ai voti: Beppe segna quando può, Anna sceglie e la partita prende quella data', async () => {
  await anna.go('/match/new');
  await anna.type('venue', 'Campo Voto');
  await anna.tap('poll');
  await anna.tap('submit');
  await anna.t('share-fresh').waitFor();
  const read = () => row("select id, starts_at, date_options from matches where league_id = $1 and venue = 'Campo Voto'", [leagueId]);
  const before = await read();
  must(before.date_options.length === 2, `proposte: ${before.date_options}`);
  await beppe.go('/home');
  await beppe.tap('vote-date');
  await beppe.tap('date-1');
  await beppe.shot('sondaggio');
  await beppe.tap('save-dates');
  await beppe.see('Segnato');
  await anna.go(`/match/${before.id}/dates`);
  await anna.see('1 disponibile: Beppe');
  await anna.tap('choose-1'); // la conferma si accetta da sola
  await anna.see('Data decisa, avvisati tutti');
  const after = await read();
  must(after.date_options === null && after.starts_at.getTime() === new Date(before.date_options[1]).getTime(), JSON.stringify(after));
});

await step('Porto un amico: occupa un posto, si vede chi lo porta e si può togliere', async () => {
  const { id } = await row("select id from matches where league_id = $1 and venue = 'Campo Voto'", [leagueId]);
  const going = async () => (await row("select count(*)::int n from match_participants where match_id = $1 and response = 'going'", [id])).n;
  const had = await going();
  await beppe.go(`/match/${id}`);
  await beppe.tap('bring-friend');
  await beppe.type('friend-name', 'Luca');
  await beppe.tap('friend-add');
  await beppe.see('Luca è in lista');
  await until(async () => (await going()) === had + 1, 'l\'amico non occupa il posto');
  await beppe.t('friend-remove-Luca').waitFor();
  await beppe.shot('porto-un-amico');
  await anna.go(`/match/${id}`);
  await anna.see('Lo porta Beppe');
  await anna.shot('convocazione');
  await beppe.tap('friend-remove-Luca');
  await beppe.see('Tolto dalla lista');
  await until(async () => (await going()) === had, 'l\'amico è ancora in lista');
  await db.query('delete from matches where id = $1', [id]);
});

await step('Fra di noi: due squadre nostre, ognuna col suo campo, e gol da tutte e due', async () => {
  await anna.go('/match/new');
  await anna.type('when', field(new Date(Date.now() - 2 * 3600_000)));
  await anna.type('venue', 'Campetto');
  await anna.tap('internal');
  await anna.tap('submit');
  await anna.tap('record-result');
  await anna.tap('add-Anna');
  await anna.see('Servono giocatori in tutte e due le squadre.');
  await anna.tap('side-B');
  await anna.tap('add-Dino');
  await anna.shot('fra-di-noi');
  await anna.tap('to-goals');
  await anna.tap('goal-Anna');
  await anna.tap('assist-none');
  await anna.tap('goal-Dino');
  await anna.tap('assist-none');
  await anna.tap('goal-Dino');
  await anna.tap('assist-none');
  await anna.tap('save-result');
  await anna.t('go-vote').waitFor();
  const m = await row("select id, internal, team_a_name, team_b_name, score_a, score_b from matches where league_id = $1 and venue = 'Campetto'", [leagueId]);
  must(m.internal && m.team_a_name === 'Chiari' && m.team_b_name === 'Scuri' && m.score_a === 1 && m.score_b === 2, JSON.stringify(m));
  const sides = (await db.query('select team from match_participants where match_id = $1 and played order by team', [m.id])).rows.map((r) => r.team).join();
  must(sides === 'A,B', `squadre: ${sides}`);
  await db.query('delete from matches where id = $1', [m.id]);
});

await step('Numero di maglia: uno per ciascuno, e chi prova a prendere quello di un altro lo legge subito', async () => {
  const shirt = async (name) => (await row('select shirt_number from members_view where league_id = $1 and name = $2', [leagueId, name])).shirt_number;
  // Beppe ha gia' la scheda aperta: il numero preso da Anna gli arriva senza ricaricare
  await beppe.go('/settings/profile');
  await beppe.t('shirt-number').waitFor();
  await anna.go('/settings/profile');
  await anna.type('shirt-number', '7');
  await anna.tap('save-profile');
  await until(async () => (await shirt('Anna')) === 7, 'il numero di Anna non è arrivato');
  await beppe.type('shirt-number', '7');
  await beppe.see('Il 7 è già di Anna');
  await beppe.shot('numero-preso');
  must(await beppe.t('save-profile').isDisabled(), 'si può salvare un numero già preso');

  // anche un ospite ha il suo, scelto insieme al nome
  await anna.go('/league/member');
  await anna.type('guest-name', 'Nino');
  await anna.type('shirt-number', '7');
  must(await anna.t('save-guest').isDisabled(), 'un ospite può prendere un numero già preso');
  await anna.type('shirt-number', '99');
  await anna.tap('save-guest');
  await until(async () => (await row("select shirt_number from members_view where league_id = $1 and name = 'Nino'", [leagueId]))?.shirt_number === 99, 'l\'ospite non ha il suo numero');
  await db.query("delete from league_members where league_id = $1 and guest_name = 'Nino'", [leagueId]);
});

await step('Un assist senza marcatore conta, e il gol resta di nessuno', async () => {
  await anna.go('/match/new');
  await anna.type('when', field(new Date(Date.now() - 2 * 3600_000)));
  await anna.type('venue', 'Oratorio');
  await anna.tap('submit');
  await anna.tap('record-result');
  await anna.tap('add-Anna');
  await anna.tap('add-Dino');
  await anna.tap('to-goals');
  await anna.tap('solo-assist');
  await anna.tap('goal-Anna');
  await anna.t('remove-assist-0').waitFor();
  must((await anna.t('score-A').textContent()) === '1', 'il gol senza marcatore non è nel punteggio');
  await anna.shot('solo-assist');
  await anna.tap('save-result');
  await anna.t('go-vote').waitFor();
  const m = await row("select id, score_a from matches where league_id = $1 and venue = 'Oratorio'", [leagueId]);
  const a = await row("select r.extra_assists from roster_view r join members_view v on v.id = r.member_id where r.match_id = $1 and v.name = 'Anna'", [m.id]);
  must(m.score_a === 1 && a.extra_assists === 1 && (await row('select count(*)::int n from goals where match_id = $1', [m.id])).n === 0, `assist non registrato: ${JSON.stringify([m, a])}`);
  await db.query('delete from matches where id = $1', [m.id]);
});

await step('Nessuno vota: si passa con un tocco, e restano risultato, racconto, presenze e gol', async () => {
  await anna.go('/match/new');
  await anna.shot('come-ultima-volta');
  const count = async () => (await row('select count(*)::int n from matches where league_id = $1', [leagueId])).n;
  const had = await count();
  await anna.tap('same-again'); // la conferma si accetta da sola
  await anna.see('Convocazione inviata');
  must((await count()) === had + 1, 'un tocco non ha creato la partita');
  await db.query("delete from matches where league_id = $1 and status = 'scheduled' and starts_at > now()", [leagueId]);
  await anna.go('/match/new');
  await anna.type('when', field(new Date(Date.now() - 2 * 3600_000)));
  await anna.type('venue', 'Campo Zitto');
  await anna.tap('submit');
  await anna.tap('record-result');
  for (const n of ['Anna', 'Dino']) await anna.tap(`add-${n}`);
  await anna.tap('to-goals');
  for (let i = 0; i < 3; i++) { await anna.tap('goal-Dino'); await anna.tap('assist-Anna'); }
  await anna.tap('save-result');
  await anna.t('go-vote').waitFor();
  const { id } = await row("select id from matches where league_id = $1 and venue = 'Campo Zitto'", [leagueId]);
  await anna.t('story').waitFor();
  await anna.see('Tripletta di Dino.');
  await anna.go('/home');
  await anna.tap('skip-vote-home');
  await anna.see('Va bene, stavolta passi');
  await until(async () => (await anna.t('todo-vote').count()) === 0, 'la Home chiede ancora di votare');
  await anna.go(`/match/${id}`);
  await anna.see('Stavolta non voti');
  await anna.shot('passo');
  // ci si puo' ripensare
  await anna.tap('unskip-vote');
  await anna.t('go-vote').waitFor();
  await anna.tap('skip-vote');
  await anna.t('unskip-vote').waitFor();
  const { error } = await others.find((o) => o.name === 'Dino').api.rpc('skip_vote', { p_match: id });
  if (error) throw error;
  await until(async () => (await row('select status from matches where id = $1', [id])).status === 'closed', 'senza nessuno che vota la partita resta aperta');
  await anna.see('Stavolta nessuno ha fatto le pagelle.');
  must((await anna.t('open-votes').count()) === 0, 'non ci sono voti da aprire');
  await anna.shot('senza-voti');
  await image(anna, 'share-poster', 'locandina-senza-voti');
  await anna.go('/home');
  must((await anna.t('todo-reveal').count()) === 0, 'invita a scoprire un voto che non c\'e\'');
  await anna.shot('home-senza-voti');
});

await step('Sondaggio scaduto: chi organizza sceglie una data passata e inserisce il risultato', async () => {
  await anna.go('/match/new');
  await anna.type('venue', 'Campo Scaduto');
  await anna.tap('poll');
  await anna.tap('submit');
  await anna.t('share-fresh').waitFor();
  const { id } = await row("select id from matches where league_id = $1 and venue = 'Campo Scaduto'", [leagueId]);
  const gone = [50, 26].map((h) => new Date(Date.now() - h * 3600_000).toISOString());
  await db.query('update matches set date_options = $2::timestamptz[], starts_at = $3 where id = $1', [id, gone, gone[0]]);
  await anna.go('/home');
  await anna.t('todo-date').waitFor();
  await quiet(anna, "Com'è finita?");
  await anna.shot('sondaggio-scaduto-home');
  await anna.tap('todo-date');
  await anna.see(/sono tutte passate/);
  await anna.shot('sondaggio-scaduto');
  await anna.tap('choose-1'); // la conferma si accetta da sola
  await anna.see('Data decisa');
  // si torna in Home, dove ora si chiede il risultato
  await anna.t('todo-result').waitFor();
  must((await row('select date_options from matches where id = $1', [id])).date_options === null, 'sondaggio ancora aperto');
  await anna.tap('todo-result');
  await anna.t('to-goals').waitFor();
  await db.query('delete from matches where id = $1', [id]);
});

await step('Ogni schermata si apre, chiara e scura, senza errori', async () => {
  const dino = others.find((o) => o.name === 'Dino').id;
  const pages = ['/home', '/matches', '/rankings', '/players', '/me', `/player/${dino}`, `/player/${dino}/card`, `/player/${dino}/matches`,
    `/match/${matchId}`, `/match/${matchId}/votes`, `/compare?a=${dino}&b=${dino}`, '/match/new', '/league', '/league/rules', '/league/hall', '/league/log',
    '/league/money', '/league/seasons', '/league/member', '/league/switch', '/notifications', '/settings', '/settings/profile', '/settings/notifications', '/settings/account'];
  for (const scheme of ['light', 'dark']) {
    await anna.page.emulateMedia({ colorScheme: scheme });
    for (const path of pages) {
      await anna.go(path);
      await anna.page.waitForTimeout(700);
      const text = await anna.page.evaluate(() => document.body.innerText);
      must(text.trim().length > 20, `${path} (${scheme}) è vuota`);
      must(!/Unmatched Route|Qualcosa è andato storto|undefined|NaN|\[object/.test(text), `${path} (${scheme}): ${text.slice(0, 300)}`);
      await anna.shot(`${scheme}${path.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, 'x').replace(/[^a-zx]+/gi, '-')}`);
    }
  }
  await anna.page.emulateMedia({ colorScheme: 'light' });
});

await step('Il link della convocazione apre proprio quella partita', async () => {
  await beppe.go(`/join/${code}?m=${matchId}`);
  await until(() => beppe.page.url().endsWith(`/match/${matchId}`), `aperta un'altra pagina: ${beppe.page.url()}`);
  await beppe.t('pagella-Dino').waitFor();
});

await step('Profilo a schede, impostazioni dall\'ingranaggio e avvisi raccolti per partita', async () => {
  await beppe.go('/me');
  await beppe.shot('profilo');
  await beppe.tap('profile-career');
  await beppe.see('Premi e traguardi');
  await beppe.shot('profilo-di-sempre');
  await beppe.t('last-matches').waitFor();
  await beppe.tap('settings');
  await beppe.shot('impostazioni');
  await beppe.tap('go-account');
  await beppe.t('change-email').waitFor();
});

await step('Beppe cambia password ed email dalle impostazioni', async () => {
  await beppe.tap('change-password');
  await beppe.type('new-password', 'altra-password-7');
  await beppe.tap('show-password');
  must((await beppe.t('new-password').getAttribute('type')) !== 'password', 'la password non si vede');
  await beppe.tap('save-password');
  await beppe.see('Password cambiata');
  const login = (email) => createClient(API, KEY, { auth: { persistSession: false } }).auth.signInWithPassword({ email, password: 'altra-password-7' });
  must(!(await login(beppe.email)).error, 'la password nuova non funziona');

  // due codici diversi, uno per indirizzo. Lo stack locale si accontenta del primo, il progetto online li vuole entrambi.
  const next = `beppe-nuovo-${run}@test.local`;
  const seen = (await mails(beppe.email)).length;
  await beppe.tap('change-email');
  await beppe.type('new-email', next);
  await beppe.tap('send-email-codes');
  await beppe.type('old-code', await code6(beppe.email, seen));
  await beppe.type('new-code', await code6(next));
  await beppe.tap('confirm-email');
  await beppe.see('Email cambiata');
  must(!(await login(next)).error, 'con la nuova email non si entra');
  beppe.email = next;
});

await step('Beppe elimina l\'account; agli altri resta la partita senza il suo nome', async () => {
  await beppe.go('/settings/account');
  await beppe.tap('open-delete');
  await beppe.type('delete-word', 'elimina');
  await beppe.tap('delete-account');
  await beppe.t('to-sign-up').waitFor();
  must(!(await row('select 1 from auth.users where email = $1', [beppe.email])), 'account ancora presente');
  await anna.go(`/match/${matchId}`);
  await anna.see(/Ex giocatore/);
  await quiet(anna, 'Beppe');
});

await browser.close();
server.close();
await db.end();
if (problems.length) {
  console.error(`\nErrori JavaScript durante la prova:\n${[...new Set(problems)].join('\n')}`);
  process.exit(1);
}
console.log(`\n${steps} passaggi riusciti.`);
