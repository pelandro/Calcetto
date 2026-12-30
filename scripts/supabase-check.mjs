/** Controlla il progetto online con la sola chiave pubblica, cioe' quello che vedrebbe un estraneo. Non scrive niente. */
const { EXPO_PUBLIC_SUPABASE_URL: url, EXPO_PUBLIC_SUPABASE_KEY: key } = process.env;
const get = (path) => fetch(url + path, { headers: { apikey: key } });

const run = async () => {
  const settings = await get('/auth/v1/settings');
  if (!settings.ok) throw new Error(`Il servizio di accesso risponde ${settings.status}`);
  const s = await settings.json();
  if (!s.external.email || s.mailer_autoconfirm) throw new Error('La registrazione con codice via email non e\' attiva');
  const problems = [];
  for (const t of ['profiles', 'leagues', 'league_members', 'matches', 'votes', 'ballots', 'push_tokens', 'notifications', 'audit_log', 'client_errors', 'members_view', 'roster_view']) {
    const res = await get(`/rest/v1/${t}?select=*&limit=1`);
    // 401/403: la tabella esiste ma e' negata. Qualunque altra risposta va guardata.
    if (![401, 403].includes(res.status)) problems.push(`${t} (${res.status})`);
  }
  if (problems.length) throw new Error(`Risposta inattesa a un estraneo: ${problems.join(', ')}`);
  // la domanda che il sito degli inviti fa per non far mettere in pausa il progetto
  const ping = await fetch(`${url}/rest/v1/rpc/ping`, { method: 'POST', headers: { apikey: key } });
  if (!ping.ok) throw new Error(`Il controllo anti-pausa non risponde (${ping.status})`);
  console.log('::notice::Database online: registrazione via codice attiva, nessuna tabella leggibile da estranei');
};

run().catch((e) => {
  console.error(`::error::${e.message}`);
  process.exitCode = 1;
});
