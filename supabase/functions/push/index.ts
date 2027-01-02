/**
 * Funzione Supabase "push": la chiama solo il database (private.dispatch_push), con la parola d'ordine.
 * Le chiavi di Apple e Google stanno nei segreti del progetto, messi dal flusso "Configura Supabase".
 */
import { check, deliver, type Config, type Message } from './send.ts';

declare const Deno: { env: { get(name: string): string | undefined }; serve(handler: (req: Request) => Promise<Response>): void };

const env = (name: string) => Deno.env.get(name)?.trim() || undefined;

const config = (): Config => {
  const key = env('APNS_KEY_P8');
  const keyId = env('APNS_KEY_ID');
  const teamId = env('APPLE_TEAM_ID');
  let fcm: Config['fcm'];
  try {
    fcm = JSON.parse(env('FCM_SERVICE_ACCOUNT') ?? 'null') ?? undefined;
  } catch {
    console.error('FCM_SERVICE_ACCOUNT non e\' un file JSON');
  }
  return {
    apns: key && keyId && teamId ? { key, keyId, teamId, topic: env('APNS_TOPIC') ?? 'it.terzotempo.app', host: env('APNS_HOST') } : undefined,
    fcm,
  };
};

Deno.serve(async (req) => {
  const secret = env('PUSH_SECRET');
  if (!secret || req.headers.get('x-push-secret') !== secret) return new Response('Non autorizzato', { status: 401 });
  const body = (await req.json().catch(() => null)) as Message[] | { check: true } | null;
  if (body && !Array.isArray(body) && body.check) return Response.json(await check(config()));
  if (!Array.isArray(body)) return new Response('Richiesta non valida', { status: 400 });
  const data = await deliver(body, config());
  // nel registro solo i motivi: mai indirizzi dei telefoni o testi
  const errors = data.flatMap((o) => (o.status === 'error' ? [o.details.reason] : []));
  if (errors.length) console.warn(`push: ${errors.length} non consegnate: ${[...new Set(errors)].join(', ')}`);
  return Response.json({ data });
});
