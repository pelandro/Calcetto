import { generateKeyPairSync, verify } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { check, deliver, type Config, type Message } from '../../supabase/functions/push/send';

// chiavi vere, generate al momento: le firme si controllano come farebbero Apple e Google
const pem = { type: 'pkcs8', format: 'pem' } as const;
const ec = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 });

const config = (fetch: typeof globalThis.fetch, id = 'k'): Config => ({
  fetch,
  apns: { key: String(ec.privateKey.export(pem)), keyId: `KEY-${id}`, teamId: 'TEAM', topic: 'it.terzotempo.app' },
  fcm: { client_email: `${id}@progetto.iam`, private_key: String(rsa.privateKey.export(pem)), project_id: 'progetto' },
});

const message = (platform: 'ios' | 'android', token = 'abc'): Message => ({ token, platform, title: 'Pagelle da fare', body: 'Vota i compagni.', badge: 2, data: { kind: 'voting_open', matchId: 'm', leagueId: 'l' } });

const json = (token: string) => token.split('.').slice(0, 2).map((p) => JSON.parse(Buffer.from(p, 'base64url').toString()));
const signed = (token: string, key: Parameters<typeof verify>[2]) => {
  const [head, claims, signature] = token.split('.');
  return verify('sha256', Buffer.from(`${head}.${claims}`), key, Buffer.from(signature, 'base64url'));
};

/** Finge Apple e Google, e tiene quello che ricevono. */
const server = (answers: Record<string, [number, unknown]> = {}) => {
  const calls: { url: string; headers: Record<string, string>; body: any }[] = [];
  const fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), headers: (init.headers ?? {}) as Record<string, string>, body: typeof init.body === 'string' ? JSON.parse(init.body) : init.body });
    if (String(url).includes('oauth2')) return Response.json({ access_token: 'gettone-google' });
    const [status, body] = Object.entries(answers).find(([k]) => String(url).includes(k) || String(init.body).includes(k))?.[1] ?? [200, {}];
    return Response.json(body, { status });
  }) as typeof globalThis.fetch;
  return { fetch, calls };
};

describe('notifiche ad Apple e Google', () => {
  it('ad Apple arriva una richiesta firmata, con il testo e cosa aprire', async () => {
    const s = server();
    expect(await deliver([message('ios')], config(s.fetch, 'a'))).toEqual([{ status: 'ok' }]);
    const [call] = s.calls;
    expect(call.url).toBe('https://api.push.apple.com/3/device/abc');
    expect(call.headers['apns-topic']).toBe('it.terzotempo.app');
    expect(call.headers['apns-push-type']).toBe('alert');
    const token = call.headers.authorization.replace('bearer ', '');
    expect(json(token)).toEqual([{ alg: 'ES256', kid: 'KEY-a' }, { iss: 'TEAM', iat: expect.any(Number) }]);
    expect(signed(token, { key: ec.publicKey, dsaEncoding: 'ieee-p1363' })).toBe(true);
    // l'app legge cosa aprire da "body", accanto ad "aps"
    expect(call.body).toEqual({
      aps: { alert: { title: 'Pagelle da fare', body: 'Vota i compagni.' }, sound: 'default', badge: 2 },
      body: { kind: 'voting_open', matchId: 'm', leagueId: 'l' },
    });
  });

  it('a Google arrivano solo dati, nella forma che l\'app disegna da se\'', async () => {
    const s = server();
    expect(await deliver([message('android')], config(s.fetch, 'b'))).toEqual([{ status: 'ok' }]);
    const [auth, send] = s.calls;
    const assertion = auth.body.get('assertion');
    expect(signed(assertion, rsa.publicKey)).toBe(true);
    expect(json(assertion)[1]).toMatchObject({ iss: 'b@progetto.iam', scope: 'https://www.googleapis.com/auth/firebase.messaging' });
    expect(send.url).toBe('https://fcm.googleapis.com/v1/projects/progetto/messages:send');
    expect(send.headers.authorization).toBe('Bearer gettone-google');
    expect(send.body.message.notification).toBeUndefined();
    expect(send.body.message.android.priority).toBe('HIGH');
    expect(send.body.message.data).toMatchObject({ title: 'Pagelle da fare', message: 'Vota i compagni.', channelId: 'default', badge: '2' });
    expect(JSON.parse(send.body.message.data.body)).toEqual({ kind: 'voting_open', matchId: 'm', leagueId: 'l' });
    // tutti i valori sono testo: Google rifiuta il resto
    expect(Object.values(send.body.message.data).every((v) => typeof v === 'string')).toBe(true);
  });

  it('un esito per messaggio, nello stesso ordine: telefono sparito, momento storto, rifiuto', async () => {
    const s = server({
      via: [410, { reason: 'Unregistered' }],
      vecchio: [400, { reason: 'BadDeviceToken' }],
      pieno: [503, { reason: 'ServiceUnavailable' }],
      altro: [400, { reason: 'DeviceTokenNotForTopic' }],
      tolto: [404, { error: { status: 'NOT_FOUND', details: [{ errorCode: 'UNREGISTERED' }] } }],
    });
    const out = await deliver(['via', 'vecchio', 'pieno', 'altro'].map((t) => message('ios', t)).concat(message('android', 'tolto'), message('ios', 'buono')), config(s.fetch, 'c'));
    expect(out.map((o) => (o.status === 'ok' ? 'ok' : o.details.error))).toEqual(['DeviceNotRegistered', 'DeviceNotRegistered', 'Retry', 'Failed', 'DeviceNotRegistered', 'ok']);
  });

  it('senza rete si ritenta, senza chiavi no', async () => {
    const down = (async () => { throw new Error('rete'); }) as typeof fetch;
    expect((await deliver([message('ios')], config(down, 'd')))[0]).toMatchObject({ details: { error: 'Retry' } });
    expect((await deliver([message('android')], { fetch: down }))[0]).toMatchObject({ details: { error: 'Failed', reason: 'NotConfigured' } });
  });

  it('la prova delle chiavi scrive a un telefono inventato e capisce se ci hanno riconosciuto', async () => {
    const good = server({ '/3/device/': [400, { reason: 'BadDeviceToken' }], 'messages:send': [400, { error: { status: 'INVALID_ARGUMENT' } }] });
    expect(await check(config(good.fetch, 'e'))).toEqual({ apns: 'ok', fcm: 'ok' });
    const bad = server({ '/3/device/': [403, { reason: 'InvalidProviderToken' }], 'messages:send': [403, { error: { status: 'PERMISSION_DENIED' } }] });
    expect(await check(config(bad.fetch, 'f'))).toEqual({ apns: 'InvalidProviderToken', fcm: 'PERMISSION_DENIED' });
    expect(await check({ fetch: bad.fetch })).toEqual({ apns: 'non configurato', fcm: 'non configurato' });
  });
});
