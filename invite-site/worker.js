/**
 * Il sito degli inviti e' fatto di soli file. In piu', qualche volta al giorno, fa una domanda al database: Supabase mette
 * in pausa i progetti gratuiti che per una settimana ricevono poche richieste, per esempio durante la pausa estiva.
 * Indirizzo e chiave pubblica del progetto si mettono nel pannello di Cloudflare (docs/DISTRIBUZIONE.md): qui non ci stanno.
 */
const ask = async (env) => {
  const url = env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const key = env.SUPABASE_KEY?.trim();
  if (!url || !key) return 'Non configurato: in Cloudflare mancano SUPABASE_URL e SUPABASE_KEY';
  try {
    const res = await fetch(`${url}/rest/v1/rpc/ping`, { method: 'POST', headers: { apikey: key } });
    return res.ok ? null : `Il database risponde ${res.status}`;
  } catch {
    return 'Database non raggiungibile';
  }
};

const worker = {
  // solo per controllare a mano che funzioni; tutto il resto sono i file del sito
  async fetch(request, env) {
    if (new URL(request.url).pathname !== '/controllo') return env.ASSETS.fetch(request);
    const problem = await ask(env);
    return new Response(problem ?? 'Tutto a posto: il database risponde', {
      status: problem ? 503 : 200,
      headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
    });
  },
  async scheduled(_event, env) {
    const problem = await ask(env);
    // cosi' nel pannello di Cloudflare l'esecuzione risulta fallita
    if (problem) throw new Error(problem);
  },
};

export default worker;
