/**
 * Spedisce le notifiche direttamente ad Apple (APNs) e Google (FCM). Solo funzioni standard del web:
 * gira nella funzione Supabase e, uguale, nei test.
 */

export interface Message {
  token: string;
  platform: string;
  title: string;
  body: string;
  /** Numero sull'icona: le pagelle ancora da fare. */
  badge?: number;
  /** Cosa aprire quando la si tocca. */
  data: Record<string, unknown>;
}

/** La forma che il database si aspetta, un esito per messaggio e nello stesso ordine. */
export type Outcome = { status: 'ok' } | { status: 'error'; details: { error: 'DeviceNotRegistered' | 'Retry' | 'Failed'; reason: string } };

export interface Config {
  apns?: { key: string; keyId: string; teamId: string; topic: string; host?: string };
  /** Il file JSON dell'account di servizio di Firebase. */
  fcm?: { client_email: string; private_key: string; project_id: string; tokenUrl?: string; host?: string };
  fetch?: typeof fetch;
}

const ok: Outcome = { status: 'ok' };
const error = (e: 'DeviceNotRegistered' | 'Retry' | 'Failed', reason: string): Outcome => ({ status: 'error', details: { error: e, reason } });
const busy = (status: number) => status === 429 || status >= 500;

const base64url = (data: ArrayBuffer | string) => {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
  let raw = '';
  for (const b of bytes) raw += String.fromCharCode(b);
  return btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

/** La chiave privata dal testo PEM. Accetta anche a capo scritti come "\n", come capita copiando nei segreti. */
const privateKey = (pem: string, algorithm: RsaHashedImportParams | EcKeyImportParams) => {
  const body = pem.replace(/\\n/g, '\n').replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey('pkcs8', der, algorithm, false, ['sign']);
};

const jwt = async (header: object, claims: object, key: CryptoKey, algorithm: AlgorithmIdentifier | EcdsaParams) => {
  const unsigned = `${base64url(JSON.stringify(header))}.${base64url(JSON.stringify(claims))}`;
  const signature = await crypto.subtle.sign(algorithm, key, new TextEncoder().encode(unsigned));
  return `${unsigned}.${base64url(signature)}`;
};

// Apple non vuole un gettone nuovo a ogni richiesta e Google ne da' uno che vale un'ora: si tengono per un po'.
const cache = new Map<string, { value: Promise<string>; until: number }>();
const cached = (id: string, make: () => Promise<string>) => {
  const hit = cache.get(id);
  if (hit && hit.until > Date.now()) return hit.value;
  const value = make();
  cache.set(id, { value, until: Date.now() + 40 * 60_000 });
  value.catch(() => cache.delete(id));
  return value;
};

const now = () => Math.floor(Date.now() / 1000);

async function apns(m: Message, c: NonNullable<Config['apns']>, send: typeof fetch): Promise<Outcome> {
  const token = await cached(`apns:${c.keyId}:${c.teamId}`, async () =>
    jwt({ alg: 'ES256', kid: c.keyId }, { iss: c.teamId, iat: now() }, await privateKey(c.key, { name: 'ECDSA', namedCurve: 'P-256' }), { name: 'ECDSA', hash: 'SHA-256' }));
  const res = await send(`${c.host ?? 'https://api.push.apple.com'}/3/device/${encodeURIComponent(m.token)}`, {
    method: 'POST',
    headers: {
      authorization: `bearer ${token}`,
      'apns-topic': c.topic,
      'apns-push-type': 'alert',
      'apns-priority': '10',
      // un avviso di ieri non serve piu'
      'apns-expiration': String(now() + 6 * 3600),
    },
    // "body" accanto ad "aps" e' dove l'app va a leggere cosa aprire
    body: JSON.stringify({ aps: { alert: { title: m.title, body: m.body }, sound: 'default', badge: m.badge }, body: m.data }),
  });
  if (res.ok) {
    await res.body?.cancel();
    return ok;
  }
  const reason = ((await res.json().catch(() => ({}))) as { reason?: string }).reason ?? String(res.status);
  if (res.status === 410 || reason === 'BadDeviceToken') return error('DeviceNotRegistered', reason);
  return error(busy(res.status) ? 'Retry' : 'Failed', reason);
}

async function accessToken(c: NonNullable<Config['fcm']>, send: typeof fetch) {
  const url = c.tokenUrl ?? 'https://oauth2.googleapis.com/token';
  return cached(`fcm:${c.client_email}`, async () => {
    const assertion = await jwt(
      { alg: 'RS256', typ: 'JWT' },
      { iss: c.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: url, iat: now(), exp: now() + 3600 },
      await privateKey(c.private_key, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }),
      'RSASSA-PKCS1-v1_5',
    );
    const res = await send(url, { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }) });
    const json = (await res.json().catch(() => ({}))) as { access_token?: string; error?: string };
    if (!res.ok || !json.access_token) throw new Error(`Google non accetta l'account di servizio: ${json.error ?? res.status}`);
    return json.access_token;
  });
}

async function fcm(m: Message, c: NonNullable<Config['fcm']>, send: typeof fetch): Promise<Outcome> {
  const res = await send(`${c.host ?? 'https://fcm.googleapis.com'}/v1/projects/${c.project_id}/messages:send`, {
    method: 'POST',
    headers: { authorization: `Bearer ${await accessToken(c, send)}`, 'content-type': 'application/json' },
    // solo dati, senza "notification": la notifica la disegna l'app, con il suo canale e il tocco che apre la schermata giusta
    body: JSON.stringify({
      message: {
        token: m.token,
        data: { title: m.title, message: m.body, body: JSON.stringify(m.data), channelId: 'default', ...(m.badge === undefined ? {} : { badge: String(m.badge) }) },
        android: { priority: 'HIGH', ttl: '21600s' },
      },
    }),
  });
  if (res.ok) {
    await res.body?.cancel();
    return ok;
  }
  const json = (await res.json().catch(() => ({}))) as { error?: { status?: string; details?: { errorCode?: string }[] } };
  const reason = json.error?.details?.find((d) => d.errorCode)?.errorCode ?? json.error?.status ?? String(res.status);
  if (reason === 'UNREGISTERED' || reason === 'SENDER_ID_MISMATCH') return error('DeviceNotRegistered', reason);
  return error(busy(res.status) ? 'Retry' : 'Failed', reason);
}

export async function deliver(messages: Message[], config: Config): Promise<Outcome[]> {
  const send = config.fetch ?? fetch;
  return Promise.all(messages.map(async (m) => {
    try {
      if (m.platform === 'ios') return config.apns ? await apns(m, config.apns, send) : error('Failed', 'NotConfigured');
      if (m.platform === 'android') return config.fcm ? await fcm(m, config.fcm, send) : error('Failed', 'NotConfigured');
      return error('Failed', 'UnknownPlatform');
    } catch (e) {
      // la rete puo' mancare per un momento; una chiave scritta male no, ma dopo tre giri ci si ferma comunque
      return error('Retry', e instanceof Error ? e.message : 'Errore');
    }
  }));
}

/**
 * Prova le chiavi senza avvisare nessuno: si scrive a un telefono inventato. Se la risposta e'
 * «quel telefono non esiste», vuol dire che Apple o Google ci hanno riconosciuto.
 */
export async function check(config: Config): Promise<{ apns: string; fcm: string }> {
  const probe = async (platform: 'ios' | 'android', token: string, known: string[]) => {
    if (!(platform === 'ios' ? config.apns : config.fcm)) return 'non configurato';
    const [r] = await deliver([{ token, platform, title: 'Prova', body: 'Prova', data: {} }], config);
    const reason = r.status === 'ok' ? 'ok' : r.details.reason;
    return reason === 'ok' || known.includes(reason) ? 'ok' : reason;
  };
  return {
    apns: await probe('ios', '0'.repeat(64), ['BadDeviceToken']),
    fcm: await probe('android', 'prova', ['INVALID_ARGUMENT', 'UNREGISTERED']),
  };
}
