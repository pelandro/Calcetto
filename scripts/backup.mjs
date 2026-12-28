/**
 * Copia di sicurezza del database online, cifrata prima di lasciare il server di GitHub: il repository e' pubblico
 * e chiunque puo' scaricare i file prodotti dai flussi. Lo lancia "Copia di sicurezza"; con DB_URL lavora su un altro database.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';

const DIR = 'build';
const PLAIN = `${DIR}/copia.sql`;
const OUT = `${DIR}/copia-${new Date().toISOString().slice(0, 10)}.sql.gpg`;

const env = (name) => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Manca ${name} nei Secrets di GitHub`);
  return value;
};

/** Come supabase-push.mjs: il pooler risponde anche su IPv4 e il numero nel suo nome cambia da progetto a progetto. */
const urls = async () => {
  if (process.env.DB_URL) return [process.env.DB_URL];
  const ref = env('SUPABASE_PROJECT_ID');
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}`, { headers: { Authorization: `Bearer ${env('SUPABASE_ACCESS_TOKEN')}` } });
  if (!res.ok) throw new Error(`Supabase non fa leggere il progetto (${res.status}): controlla SUPABASE_PROJECT_ID e SUPABASE_ACCESS_TOKEN`);
  const { region } = await res.json();
  return [0, 1, 2].map((n) => `postgresql://postgres.${ref}:${encodeURIComponent(env('SUPABASE_DB_PASSWORD'))}@aws-${n}-${region}.pooler.supabase.com:5432/postgres`);
};

const run = async () => {
  const secret = env('BACKUP_PASSWORD');
  if (secret.length < 20) throw new Error('BACKUP_PASSWORD e\' troppo corta: servono almeno 20 caratteri, perche\' il file cifrato e\' scaricabile da chiunque');
  mkdirSync(DIR, { recursive: true });
  try {
    // l'archivio foto no: e' un elenco di file che la copia non contiene, e la sua configurazione la creano le migrazioni
    let done = false;
    for (const url of await urls()) {
      const password = new URL(url).password;
      if (process.env.GITHUB_ACTIONS) console.log(`::add-mask::${password}`);
      const r = spawnSync('npx', ['supabase', 'db', 'dump', '--data-only', '--use-copy', '--schema', 'auth,public,private', '--db-url', url, '-f', PLAIN], { encoding: 'utf8' });
      done = r.status === 0;
      if (done) break;
      console.log(`${r.stdout}${r.stderr}`.replaceAll(password, '***'));
    }
    if (!done) throw new Error('Database non raggiungibile: il dettaglio e\' nel registro qui sopra');

    // una copia a cui manca qualcosa e' peggio di nessuna copia
    const sql = readFileSync(PLAIN, 'utf8');
    for (const t of ['"auth"."users"', '"public"."profiles"', '"public"."leagues"', '"public"."matches"', '"public"."match_participants"', '"public"."votes"'])
      if (!sql.includes(`COPY ${t} `)) throw new Error(`Nella copia manca ${t}`);

    const gpg = (args, input) => spawnSync('gpg', ['--batch', '--yes', '--pinentry-mode', 'loopback', '--passphrase-fd', '0', ...args], { input, encoding: 'utf8', maxBuffer: 1 << 30 });
    const sealed = gpg(['--symmetric', '--cipher-algo', 'AES256', '--s2k-digest-algo', 'SHA512', '--s2k-count', '65011712', '-o', OUT, PLAIN], secret);
    if (sealed.status !== 0) throw new Error(`Cifratura non riuscita: ${sealed.stderr}`);
    if (gpg(['--decrypt', OUT], secret).stdout !== sql) throw new Error('La copia cifrata non si riapre');
    console.log(`Copia pronta e verificata: ${OUT}, ${Math.round(statSync(OUT).size / 1024)} KB`);
  } finally {
    rmSync(PLAIN, { force: true });
  }
};

run().catch((e) => {
  console.error(`::error::${e.message}`);
  process.exitCode = 1;
});
