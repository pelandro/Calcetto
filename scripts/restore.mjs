/**
 * Rimette nel database i dati di una copia di sicurezza. Lo lancia "Ripristina una copia", in due passi:
 *
 *   node scripts/restore.mjs prova FILE.sql.gpg   apre la copia, la carica nel database LOCALE (che viene svuotato), la porta alle
 *                                                 tabelle di oggi e controlla di poter scrivere online, dove non cambia niente
 *   node scripts/restore.mjs online               sostituisce i dati online con quelli appena provati
 *
 * Online succede tutto in una volta sola: se qualcosa non torna, resta tutto com'era.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { connect, dump, env, gpg, psql, versionOf } from './online-db.mjs';

const LOCAL = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const LOCAL_ADMIN = LOCAL.replace('postgres:', 'supabase_admin:');
const READY = 'build/ripristino.sql';
const LATEST = readdirSync('supabase/migrations').map((f) => f.split('_')[0]).sort().at(-1);
/** La prima copia, del 28 dicembre 2026, non diceva ancora la sua versione. */
const UNMARKED = '20261228001000';

/** Dove chiamare la funzione delle notifiche non e' un dato della lega: resta quello di oggi, scritto da "Configura Supabase". */
const KEPT = 'push_config';

/** Della copia servono solo le righe delle tabelle e i contatori: il resto sono impostazioni della sessione. */
const parse = (sql) => ({
  tables: [...sql.matchAll(/^COPY ("(\w+)"\."(\w+)") \((.*)\) FROM stdin;\n([\s\S]*?)^\\\.$/gm)].map(([block, name, schema, , columns, rows]) => ({
    name, schema, block, columns: columns.split(', '), count: rows.split('\n').length - 1,
  })).filter((t) => t.name !== `"private"."${KEPT}"`),
  counters: [...sql.matchAll(/^SELECT pg_catalog\.setval\('"(\w+)"\."\w+"', .*;$/gm)].map(([line, schema]) => ({ schema, line })),
});

const everyTable = `from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where c.relkind = 'r' and n.nspname in ('auth', 'public', 'private') and c.relname not in ('schema_migrations', '${KEPT}')`;

const load = ({ tables, counters }) => `
begin;
set local lock_timeout = '20s';
set local search_path = '';
-- niente automatismi mentre si carica: un account rimesso non deve crearsi un secondo profilo
set local session_replication_role = replica;
do $$ begin execute (select 'truncate ' || string_agg(format('%I.%I', nspname, relname), ', ') ${everyTable.replaceAll('pg_', 'pg_catalog.pg_')}); end $$;
${tables.map((t) => `\\echo ${t.schema}.${t.name.split('"')[3]}\n${t.block}`).join('\n')}
\\echo controllo
do $$ begin
${tables.map((t) => `  if (select count(*) from ${t.name}) <> ${t.count} then raise exception 'righe'; end if;`).join('\n')}
end $$;
-- gli avvisi rimasti in coda quel giorno oggi sarebbero fuori tempo
update public.notifications set push_state = 'skipped' where push_state = 'pending';
truncate private.push_batches;
${counters.map((c) => `do $$ begin ${c.line.replace('SELECT', 'perform')} end $$;`).join('\n')}
commit;
\\echo fatto
`;

const restore = (url, data) => {
  const { ok, out, code } = psql(url, load(data));
  if (!ok || !out.endsWith('fatto')) throw new Error(`Dati non caricati, il database e' rimasto com'era. Errore ${code} su ${out.split('\n').at(-1) || 'inizio'}`);
};

/** Sul database locale: con SUPABASE_PROJECT_ID nell'ambiente lo cercherebbe con il nome di quello online. */
const cli = (...args) => {
  const { SUPABASE_PROJECT_ID: _, ...locale } = process.env;
  const r = spawnSync('npx', ['supabase', ...args], { encoding: 'utf8', env: locale });
  if (r.status !== 0) throw new Error(`supabase ${args.join(' ')} non riuscito (${`${r.stdout}${r.stderr}`.match(/SQLSTATE \w+/)?.[0] ?? 'nessun dettaglio'})`);
};

const rehearse = async (file) => {
  if (!file) throw new Error('Quale copia? node scripts/restore.mjs prova FILE.sql.gpg');
  const opened = gpg(['--decrypt', file], env('BACKUP_PASSWORD'));
  if (opened.status !== 0) throw new Error('La copia non si apre: BACKUP_PASSWORD non e\' quella usata per crearla, oppure il file e\' rovinato');
  const version = opened.stdout.match(/^-- migrazione (\d+)\n/)?.[1] ?? UNMARKED;
  let data = parse(opened.stdout);
  if (!data.tables.some((t) => t.name === '"auth"."users"' && t.count)) throw new Error('La copia non contiene nessun account');

  // le tabelle com'erano quel giorno, i dati, poi le novita' arrivate dopo: come se l'app non si fosse mai fermata
  cli('db', 'reset', '--local', '--no-seed', '--version', version);
  // il servizio di accesso lo aggiorna Supabase: qui puo' essere di una versione appena diversa
  const auth = data.tables.filter((t) => t.schema === 'auth');
  const { ok } = psql(LOCAL_ADMIN, auth.map((t) => `create table if not exists ${t.name} ();
grant all on ${t.name} to postgres;
${t.columns.map((c) => `alter table ${t.name} add column if not exists ${c} text;`).join('\n')}`).join('\n'));
  if (!ok) throw new Error('Il database di prova non e\' pronto');
  restore(LOCAL, data);
  if (version !== LATEST) {
    cli('migration', 'up', '--local');
    dump(LOCAL, READY);
    const now = parse(readFileSync(READY, 'utf8'));
    const mine = (x) => x.schema === 'auth';
    data = Object.fromEntries(['tables', 'counters'].map((k) => [k, [...data[k].filter(mine), ...now[k].filter((x) => !mine(x))]]));
    restore(LOCAL, data);
  }
  if (psql(LOCAL, versionOf).out !== LATEST) throw new Error('Il database di prova non ha le tabelle di oggi');
  writeFileSync(READY, JSON.stringify(data));

  const online = await connect();
  if (online.version !== LATEST) throw new Error('Le tabelle online non sono quelle di questa versione: avvia prima "Configura Supabase"');
  const rights = psql(online.url, `begin; set local session_replication_role = replica; rollback;
select count(*) ${everyTable} and not (has_table_privilege(c.oid, 'truncate') and has_table_privilege(c.oid, 'insert'));`);
  if (!rights.ok || rights.out !== '0') throw new Error(`Online mancano i permessi per scrivere (${rights.ok ? `${rights.out} tabelle` : rights.code})`);

  const count = (name) => data.tables.find((t) => t.name === name)?.count ?? 0;
  console.log(`::notice::Copia provata: ${count('"auth"."users"')} account, ${count('"public"."matches"')} partite, ${count('"public"."votes"')} voti. Online non e' cambiato niente.`);
};

const online = async () => {
  if (!existsSync(READY)) throw new Error('Prima serve la prova: node scripts/restore.mjs prova FILE.sql.gpg');
  const { url, version } = await connect();
  if (version !== LATEST) throw new Error('Le tabelle online sono cambiate dopo la prova: ricomincia');
  restore(url, JSON.parse(readFileSync(READY, 'utf8')));
  console.log('::notice::Dati ripristinati online.');
};

const [mode, file] = process.argv.slice(2);
const run = async () => {
  mkdirSync('build', { recursive: true });
  if (mode === 'prova') return rehearse(file);
  if (mode === 'online') return online();
  throw new Error('Scrivi prova o online');
};

run().catch((e) => {
  console.error(`::error::${e.message}`);
  // i dati in chiaro non restano sul disco se qualcosa si ferma
  rmSync(READY, { force: true });
  process.exitCode = 1;
}).finally(() => mode === 'online' && rmSync(READY, { force: true }));
