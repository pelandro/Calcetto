/**
 * Applica le migrazioni al progetto Supabase online passando dal pooler, che risponde anche su IPv4
 * (i server di GitHub non hanno IPv6). Lo lancia il flusso "Configura Supabase".
 */
import { spawnSync } from 'node:child_process';

const env = (name) => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Manca ${name} nei Secrets di GitHub`);
  return value;
};

const run = async () => {
  const ref = env('SUPABASE_PROJECT_ID');
  const password = encodeURIComponent(env('SUPABASE_DB_PASSWORD'));
  if (process.env.GITHUB_ACTIONS) console.log(`::add-mask::${password}`);

  const res = await fetch(`${process.env.SUPABASE_API ?? 'https://api.supabase.com'}/v1/projects/${ref}`, {
    headers: { Authorization: `Bearer ${env('SUPABASE_ACCESS_TOKEN')}` },
  });
  if (!res.ok) throw new Error(`Supabase non fa leggere il progetto (${res.status}): controlla SUPABASE_PROJECT_ID e SUPABASE_ACCESS_TOKEN`);
  const { region, status } = await res.json();
  console.log(`Progetto trovato: ${region}, ${status}`);

  const push = (host, ...flags) => {
    const url = `postgresql://postgres.${ref}:${password}@${host}:5432/postgres`;
    const r = spawnSync('npx', ['supabase', 'db', 'push', '--yes', `--remote=${url}`, ...flags], { encoding: 'utf8' });
    return { ok: r.status === 0, out: `${r.stdout}${r.stderr}`.replaceAll(password, '***') };
  };

  // Il numero nel nome del pooler cambia da progetto a progetto: si prova senza scrivere niente.
  let last = '';
  for (const n of [0, 1, 2]) {
    const host = `aws-${n}-${region}.pooler.supabase.com`;
    const probe = push(host, '--dry-run');
    if (!probe.ok) {
      last = probe.out;
      if (/password authentication failed/i.test(last)) throw new Error('Password del database sbagliata: correggi SUPABASE_DB_PASSWORD (si puo\' reimpostare in Database, Settings)');
      continue;
    }
    console.log(probe.out);
    const done = push(host);
    console.log(done.out);
    if (!done.ok) throw new Error('Le migrazioni non sono state applicate: il dettaglio e\' nel registro qui sopra');
    return;
  }
  console.log(last);
  throw new Error('Database non raggiungibile: il dettaglio e\' nel registro qui sopra');
};

run().catch((e) => {
  console.error(`::error::${e.message}`);
  process.exitCode = 1;
});
