/**
 * Avvia il database locale. Il servizio di accesso parte prima di quello che gli serve i testi delle email
 * e ripiegherebbe su quelli inglesi: lo si riavvia una volta che tutto e' in piedi e si aspetta che risponda.
 */
import { execFileSync } from 'node:child_process';

const run = (cmd, args) => execFileSync(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32' });
run('npx', ['supabase', 'start', '-x', 'studio,logflare,vector,imgproxy,edge-runtime,supavisor,postgres-meta']);
run('docker', ['restart', 'supabase_auth_Calcetto']);

for (let i = 0; ; i++) {
  const ok = await fetch('http://127.0.0.1:54321/auth/v1/health', { headers: { apikey: 'locale' } }).then((r) => r.ok, () => false);
  if (ok) break;
  if (i === 60) throw new Error('Il servizio di accesso locale non risponde');
  await new Promise((r) => setTimeout(r, 500));
}
console.log('Database locale pronto');
