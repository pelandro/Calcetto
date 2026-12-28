/**
 * Prima di occupare un Mac: questa versione e' quella di main, le sue prove sono verdi e il database online ha gia' le tabelle
 * che l'app si aspetta. Lo lancia "TestFlight". Con "solo prova" non si carica niente, quindi avvisa e lascia proseguire.
 */
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const PROVE = ['prove.yml', 'ios-prova.yml'];

/** Delle prove che servono, quelle non superate su un commit. Vale l'ultima esecuzione; quelle di main tengono solo pronta la parte nativa. */
export const missing = (runs) =>
  PROVE.filter((file) => {
    const last = runs
      .filter((r) => r.path.endsWith(`/${file}`) && ['pull_request', 'workflow_dispatch'].includes(r.event))
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .at(-1);
    return last?.conclusion !== 'success';
  });

const run = async () => {
  const { GITHUB_REPOSITORY: repo, GITHUB_SHA: sha, GITHUB_REF_NAME: branch, SOLO_PROVA } = process.env;
  const get = (path) => JSON.parse(execFileSync('gh', ['api', `repos/${repo}/${path}`], { encoding: 'utf8', maxBuffer: 1 << 26 }));
  const problems = [];

  if (branch !== 'main') problems.push(`Questa e' la versione di ${branch}, non di main`);

  // unendo una pull request nasce un commit nuovo: le prove stanno sull'ultimo della pull request
  const tested = [sha, ...get(`commits/${sha}/pulls`).filter((p) => p.merge_commit_sha === sha).map((p) => p.head.sha)];
  const failed = tested.map((s) => missing(get(`actions/runs?head_sha=${s}&per_page=100`).workflow_runs));
  if (failed.every((f) => f.length)) problems.push(`Prove non superate: ${failed.at(-1).join(', ')}. Avviale a mano da Actions, oppure aspetta che finiscano`);

  const { connect } = await import('./online-db.mjs');
  const latest = readdirSync('supabase/migrations').map((f) => f.split('_')[0]).sort().at(-1);
  const { version } = await connect();
  if (version < latest) problems.push(`Il database online e' fermo a ${version}, l'app vuole ${latest}: avvia prima "Configura Supabase"`);

  const level = SOLO_PROVA === 'true' ? 'warning' : 'error';
  for (const p of problems) console.log(`::${level}::${p}`);
  if (!problems.length) console.log('::notice::Versione di main, prove superate, database online aggiornato');
  else if (level === 'error') process.exitCode = 1;
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run().catch((e) => {
    console.error(`::error::${e.message}`);
    process.exitCode = 1;
  });
}
