/**
 * Copia di sicurezza del database online, cifrata prima di lasciare il server di GitHub: il repository e' pubblico
 * e chiunque puo' scaricare i file prodotti dai flussi. Lo lancia "Copia di sicurezza"; con DB_URL lavora su un altro database.
 * Per rimettere i dati al loro posto c'e' restore.mjs.
 */
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { connect, dump, env, gpg } from './online-db.mjs';

const DIR = 'build';
const PLAIN = `${DIR}/copia.sql`;
const OUT = `${DIR}/copia-${new Date().toISOString().slice(0, 10)}.sql.gpg`;

const run = async () => {
  const secret = env('BACKUP_PASSWORD');
  if (secret.length < 20) throw new Error('BACKUP_PASSWORD e\' troppo corta: servono almeno 20 caratteri, perche\' il file cifrato e\' scaricabile da chiunque');
  mkdirSync(DIR, { recursive: true });
  try {
    const { url, version } = await connect();
    dump(url, PLAIN);
    // il ripristino deve sapere com'erano fatte le tabelle quel giorno
    const sql = `-- migrazione ${version}\n${readFileSync(PLAIN, 'utf8')}`;
    writeFileSync(PLAIN, sql);

    // una copia a cui manca qualcosa e' peggio di nessuna copia
    for (const t of ['"auth"."users"', '"public"."profiles"', '"public"."leagues"', '"public"."matches"', '"public"."match_participants"', '"public"."votes"'])
      if (!sql.includes(`COPY ${t} `)) throw new Error(`Nella copia manca ${t}`);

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
