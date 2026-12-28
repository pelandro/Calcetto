/** Scrive per i passi successivi di GitHub Actions l'indirizzo e la chiave PUBBLICA del progetto. Mai quella segreta. */
import { appendFileSync } from 'node:fs';

const { SUPABASE_PROJECT_ID: ref, SUPABASE_ACCESS_TOKEN: token, SUPABASE_API = 'https://api.supabase.com', GITHUB_ENV } = process.env;

const run = async () => {
  if (!ref || !token) throw new Error('Mancano SUPABASE_PROJECT_ID o SUPABASE_ACCESS_TOKEN nei Secrets di GitHub');
  const res = await fetch(`${SUPABASE_API}/v1/projects/${ref.trim()}/api-keys`, { headers: { Authorization: `Bearer ${token.trim()}` } });
  if (!res.ok) throw new Error(`Supabase ha risposto ${res.status} alla richiesta della chiave pubblica`);
  const key = (await res.json()).find((k) => k.type === 'publishable')?.api_key;
  if (!key?.startsWith('sb_publishable_')) throw new Error('Il progetto non ha una chiave publishable: creala in Supabase, Project Settings, API Keys');
  appendFileSync(GITHUB_ENV, `EXPO_PUBLIC_SUPABASE_URL=https://${ref.trim()}.supabase.co\nEXPO_PUBLIC_SUPABASE_KEY=${key}\n`);
  console.log('Indirizzo e chiave pubblica pronti');
};

run().catch((e) => {
  console.error(`::error::${e.message}`);
  process.exitCode = 1;
});
