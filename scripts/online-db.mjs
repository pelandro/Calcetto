/** Collegamento al database online, comune a copia e ripristino. Con DB_URL si lavora su un altro database. */
import { spawnSync } from 'node:child_process';

export const env = (name) => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Manca ${name} nei Secrets di GitHub`);
  return value;
};

/** Esegue SQL. Degli errori restano solo codice e punto raggiunto: il testo potrebbe contenere dati, e il registro e' pubblico. */
export const psql = (url, input) => {
  const r = spawnSync('psql', [url, '-XAtq', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=sqlstate', '-v', 'SHOW_CONTEXT=never'], { input, encoding: 'utf8', maxBuffer: 1 << 30 });
  if (r.error) throw r.error;
  return { ok: r.status === 0, out: r.stdout.trim(), code: r.stderr.match(/ERROR: +(\w{5})/)?.[1] ?? 'collegamento non riuscito' };
};

export const versionOf = 'select max(version) from supabase_migrations.schema_migrations;';

/** Come supabase-push.mjs: il pooler risponde anche su IPv4 e il numero nel suo nome cambia da progetto a progetto. */
const urls = async () => {
  if (process.env.DB_URL) return [process.env.DB_URL];
  const ref = env('SUPABASE_PROJECT_ID');
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}`, { headers: { Authorization: `Bearer ${env('SUPABASE_ACCESS_TOKEN')}` } });
  if (!res.ok) throw new Error(`Supabase non fa leggere il progetto (${res.status}): controlla SUPABASE_PROJECT_ID e SUPABASE_ACCESS_TOKEN`);
  const { region } = await res.json();
  return [0, 1, 2].map((n) => `postgresql://postgres.${ref}:${encodeURIComponent(env('SUPABASE_DB_PASSWORD'))}@aws-${n}-${region}.pooler.supabase.com:5432/postgres`);
};

/** Il primo indirizzo che risponde e l'ultima migrazione applicata. */
export const connect = async () => {
  for (const url of await urls()) {
    if (process.env.GITHUB_ACTIONS) console.log(`::add-mask::${new URL(url).password}`);
    const { ok, out } = psql(url, versionOf);
    if (ok && out) return { url, version: out };
  }
  throw new Error('Database non raggiungibile, o senza tabelle: controlla SUPABASE_DB_PASSWORD e avvia "Configura Supabase"');
};

/** gpg riceve la password dall'ingresso: non compare fra i programmi in esecuzione. */
export const gpg = (args, secret) =>
  spawnSync('gpg', ['--batch', '--yes', '--pinentry-mode', 'loopback', '--passphrase-fd', '0', ...args], { input: secret, encoding: 'utf8', maxBuffer: 1 << 30 });

/** Dati di account, app e notifiche. L'archivio foto no: e' un elenco di file che la copia non contiene. */
export const dump = (url, file) => {
  const r = spawnSync('npx', ['supabase', 'db', 'dump', '--data-only', '--use-copy', '--schema', 'auth,public,private', '--db-url', url, '-f', file], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`Copia non riuscita: ${`${r.stdout}${r.stderr}`.replaceAll(new URL(url).password, '***')}`);
};
