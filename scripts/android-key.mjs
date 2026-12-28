/**
 * Prepara la chiave che firma l'app Android. Deve restare sempre la stessa, altrimenti gli aggiornamenti non si installano:
 * la prima volta si crea qui, poi si rilegge dal Vault cifrato del progetto Supabase, che l'app e la sua API non vedono.
 */
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import pg from 'pg';

const FILE = 'build/android.p12';
const NAME = 'android_signing_key';

const env = (name) => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Manca ${name} nei Secrets di GitHub`);
  return value;
};

/** Come supabase-push.mjs: si passa dal pooler, con il certificato di Supabase verificato. */
const connect = async () => {
  if (process.env.DB_URL) {
    const local = new pg.Client(process.env.DB_URL);
    await local.connect();
    return local;
  }
  const ref = env('SUPABASE_PROJECT_ID');
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}`, { headers: { Authorization: `Bearer ${env('SUPABASE_ACCESS_TOKEN')}` } });
  if (!res.ok) throw new Error(`Supabase non fa leggere il progetto (${res.status})`);
  const { region } = await res.json();
  const ca = readFileSync('supabase/certs/prod-ca-2021.crt', 'utf8');
  for (const n of [0, 1, 2]) {
    const db = new pg.Client({
      host: `aws-${n}-${region}.pooler.supabase.com`, port: 5432, database: 'postgres', user: `postgres.${ref}`,
      password: env('SUPABASE_DB_PASSWORD'), ssl: { ca }, connectionTimeoutMillis: 15_000,
    });
    try {
      await db.connect();
      return db;
    } catch (e) {
      console.log(`Pooler ${n}: ${e.code ?? ''} ${e.message}`);
    }
  }
  throw new Error('Database non raggiungibile: il dettaglio e\' nel registro qui sopra');
};

const run = async () => {
  mkdirSync(dirname(FILE), { recursive: true });
  const db = await connect();
  try {
    const read = async () => (await db.query('select decrypted_secret as s from vault.decrypted_secrets where name = $1', [NAME])).rows[0]?.s;
    if (!(await read())) {
      const password = randomBytes(24).toString('hex');
      execFileSync('keytool', ['-genkeypair', '-storetype', 'PKCS12', '-keystore', FILE, '-alias', 'app', '-keyalg', 'RSA', '-keysize', '4096',
        '-validity', '10950', '-dname', 'CN=Ognissanti FC', '-storepass:env', 'KEY_PASSWORD'], { env: { ...process.env, KEY_PASSWORD: password }, stdio: 'pipe' });
      await db.query('select vault.create_secret($1, $2, $3)', [
        JSON.stringify({ p12: readFileSync(FILE).toString('base64'), password }), NAME,
        'Firma dell\'app Android: non eliminarla, o gli aggiornamenti non si installano piu\'',
      ]);
      console.log('Chiave Android creata e messa al sicuro');
    }
    // si usa sempre la copia salvata: se il salvataggio non fosse riuscito meglio scoprirlo adesso
    const { p12, password } = JSON.parse(await read());
    console.log(`::add-mask::${password}`);
    writeFileSync(FILE, Buffer.from(p12, 'base64'), { mode: 0o600 });
    appendFileSync(env('GITHUB_ENV'), `ANDROID_KEY_PASSWORD=${password}\n`);
    console.log('Chiave Android pronta');
  } finally {
    await db.end();
  }
};

run().catch((e) => {
  console.error(`::error::${e.message}`);
  process.exitCode = 1;
});
