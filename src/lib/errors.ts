/** Errore gia' pronto da mostrare, con un codice per reagire (es. version_conflict). */
export class AppError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const AUTH: Record<string, string> = {
  invalid_credentials: 'Email o password non corretti.',
  user_already_exists: 'Esiste già un account con questa email. Accedi.',
  email_exists: 'Esiste già un account con questa email. Accedi.',
  weak_password: 'La password deve avere almeno 8 caratteri.',
  same_password: 'Scegli una password diversa da quella di prima.',
  otp_expired: 'Codice sbagliato o scaduto. Richiedine uno nuovo.',
  over_email_send_rate_limit: 'Troppe email inviate. Riprova fra qualche minuto.',
  over_request_rate_limit: 'Troppi tentativi. Riprova fra qualche minuto.',
  email_address_invalid: 'Questa email non è valida.',
  validation_failed: 'Controlla l\'email: non sembra valida.',
  email_not_confirmed: 'Devi ancora confermare la tua email.',
};

const DB: Record<string, string> = {
  '23514': 'Uno dei valori non è accettato. Controlla e riprova.',
  '23505': 'Questo dato esiste già.',
  '42501': 'Non hai i permessi per questa operazione.',
};

export function toAppError(e: unknown): AppError {
  if (e instanceof AppError) return e;
  const x = (e ?? {}) as { code?: string; hint?: string; message?: string; name?: string; status?: number };
  if (x.code === 'P0001') return new AppError(x.hint ?? 'refused', x.message ?? 'Operazione rifiutata.');
  if (x.code && AUTH[x.code]) return new AppError(x.code, AUTH[x.code]);
  if (x.code && DB[x.code]) return new AppError(x.code, DB[x.code]);
  if (/network|fetch|timeout|abort/i.test(`${x.name} ${x.message}`))
    return new AppError('offline', 'Non riesco a collegarmi. Controlla la connessione e riprova.');
  return new AppError(x.code ?? 'unknown', 'Qualcosa non ha funzionato. Riprova fra poco.');
}

/** Il servizio e' giu' un momento (non e' un rifiuto): le risposte in coda devono ritentare. */
const unavailable = (status: number | undefined) => status !== undefined && (status === 0 || status >= 500);

/** Scarta la busta {data, error} di Supabase. */
export async function unwrap<R extends { data: unknown; error: unknown; status?: number }>(p: PromiseLike<R>): Promise<NonNullable<Extract<R, { error: null }>['data']>> {
  let res: R;
  try {
    res = await p;
  } catch (e) {
    throw toAppError(e);
  }
  if (res.error) {
    const e = toAppError(res.error);
    if (unavailable(res.status) && (res.error as { code?: string }).code !== 'P0001') throw new AppError('offline', 'Il servizio non risponde. Riprova fra poco.');
    throw e;
  }
  return res.data as NonNullable<Extract<R, { error: null }>['data']>;
}
