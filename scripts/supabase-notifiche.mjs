/**
 * Accende le notifiche sui telefoni: pubblica la funzione "push", le consegna le chiavi di Apple e Google,
 * dice al database dove chiamarla e prova che le chiavi vadano bene. Lo lancia "Configura Supabase".
 * Senza chiavi nei Secrets non fa niente: gli avvisi restano nella campanella dell'app.
 */
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { connect, env, psql } from './online-db.mjs';

const read = (name) => process.env[name]?.trim() || '';

/** Cosa c'e' nei Secrets, controllato subito: un valore mancante o incollato a meta' si dice qui, non al primo avviso perso. */
export const keys = () => {
  const apple = ['APNS_KEY_P8', 'APNS_KEY_ID', 'APPLE_TEAM_ID'];
  const given = apple.filter(read);
  if (given.length && given.length < apple.length) throw new Error(`Per iPhone manca nei Secrets: ${apple.filter((n) => !read(n)).join(', ')}`);
  if (given.length && !read('APNS_KEY_P8').includes('PRIVATE KEY')) throw new Error('APNS_KEY_P8 deve contenere tutto il file .p8, righe BEGIN e END comprese');

  const fcm = read('FCM_SERVICE_ACCOUNT');
  if (fcm) {
    let json;
    try { json = JSON.parse(fcm); } catch { throw new Error('FCM_SERVICE_ACCOUNT deve contenere tutto il file JSON dell\'account di servizio'); }
    if (!json.client_email || !json.private_key || !json.project_id) throw new Error('FCM_SERVICE_ACCOUNT non e\' la chiave dell\'account di servizio: non confonderlo con google-services.json');
  }

  const secrets = [
    ...(given.length ? apple.map((name) => ({ name, value: read(name) })) : []),
    ...(given.length ? [{ name: 'APNS_TOPIC', value: read('APP_ID') || 'it.terzotempo.app' }] : []),
    ...(fcm ? [{ name: 'FCM_SERVICE_ACCOUNT', value: fcm }] : []),
  ];
  return { ios: given.length > 0, android: !!fcm, secrets };
};

const run = async () => {
  const { ios, android, secrets } = keys();
  if (!ios && !android) {
    console.log('::notice::Notifiche sui telefoni non configurate: vedi docs/NOTIFICHE.md');
    return;
  }
  const ref = env('SUPABASE_PROJECT_ID');
  const token = env('SUPABASE_ACCESS_TOKEN');

  const secret = randomBytes(32).toString('hex');
  if (process.env.GITHUB_ACTIONS) console.log(`::add-mask::${secret}`);
  const res = await fetch(`${process.env.SUPABASE_API ?? 'https://api.supabase.com'}/v1/projects/${ref}/secrets`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify([...secrets, { name: 'PUSH_SECRET', value: secret }]),
  });
  if (!res.ok) throw new Error(`Supabase non ha salvato le chiavi (${res.status})${res.status === 403 ? ': a SUPABASE_ACCESS_TOKEN mancano i permessi Edge Functions e Edge Functions secrets' : ''}`);
  console.log('Chiavi consegnate');

  const deploy = spawnSync('npx', ['supabase', 'functions', 'deploy', 'push', `--remote=${ref}`, '--no-verify-jwt', '--use-api', '--yes'], { encoding: 'utf8' });
  if (deploy.status !== 0) throw new Error(`La funzione non e' stata pubblicata:\n${deploy.stdout}${deploy.stderr}`);
  console.log('Funzione pubblicata');

  const url = process.env.FUNCTIONS_URL ?? `https://${ref}.supabase.co/functions/v1/push`;
  const database = await connect();
  // indirizzo e parola d'ordine li abbiamo fatti noi: niente apici da cui guardarsi
  const saved = psql(database.url, `insert into private.push_config (url, secret) values ('${url}', '${secret}')
    on conflict (one) do update set url = excluded.url, secret = excluded.secret;`);
  if (!saved.ok) throw new Error(`Il database non ha salvato l'indirizzo della funzione (${saved.code})`);

  // chiavi e funzione appena pubblicate possono metterci qualche secondo a farsi vedere
  let answer;
  for (let i = 0; i < 8 && !answer; i++) {
    if (i) await new Promise((r) => setTimeout(r, Number(process.env.RETRY_MS ?? 5000)));
    const r = await fetch(url, { method: 'POST', headers: { 'x-push-secret': secret, 'Content-Type': 'application/json' }, body: '{"check":true}' }).catch(() => null);
    if (r?.ok) answer = await r.json();
    else console.log(`La funzione non risponde ancora (${r?.status ?? 'rete'})`);
  }
  if (!answer) throw new Error('La funzione delle notifiche non risponde');

  const failed = [];
  for (const [wanted, name, result] of [[ios, 'iPhone', answer.apns], [android, 'Android', answer.fcm]]) {
    if (!wanted) console.log(`::notice::${name}: notifiche non configurate`);
    else if (result === 'ok') console.log(`::notice::${name}: chiavi accettate, notifiche attive`);
    else failed.push(`${name}: ${result}`);
  }
  if (failed.length) throw new Error(`Chiavi rifiutate. ${failed.join('; ')} (vedi docs/NOTIFICHE.md)`);
};

if (process.argv[1]?.endsWith('supabase-notifiche.mjs')) {
  run().catch((e) => {
    console.error(`::error::${e.message}`);
    process.exitCode = 1;
  });
}
