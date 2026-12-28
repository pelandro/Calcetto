import { env } from '@/lib/env';
import { formatCode } from '@/lib/format';
import { shareText } from '@/lib/share';
import { AsyncStorage } from '@/lib/storage';

const KEY = 'tt.pending-invite';

export interface PendingInvite { code: string; match?: string }

/** Un invito aperto prima di avere un account aspetta la fine della registrazione. */
export const rememberInvite = (code: string, match?: string) => AsyncStorage.setItem(KEY, JSON.stringify({ code, match }));
export async function pendingInvite(): Promise<PendingInvite | null> {
  const raw = await AsyncStorage.getItem(KEY);
  if (!raw) return null;
  // le versioni precedenti salvavano il codice da solo
  return raw.startsWith('{') ? (JSON.parse(raw) as PendingInvite) : { code: raw };
}
export const forgetInvite = () => AsyncStorage.removeItem(KEY);

/**
 * Il link da mandare. Esiste solo con un indirizzo web per gli inviti: un link «ognissanti://» nelle chat non si tocca.
 * Con `match` porta dritto a quella partita chi e' gia' nella lega, e gli altri ci arrivano dopo essere entrati.
 */
export const inviteLink = (code: string, match?: string) => (env.inviteHost ? `https://${env.inviteHost}/join/${code}${match ? `?m=${match}` : ''}` : null);

/** Il testo dell'invito: con il link, se c'e', oppure con i passi da fare. */
export function inviteMessage(o: { league: string; code: string; guest?: string; link: string | null; appLink?: string | null }) {
  const intro = o.guest
    ? `${o.guest}, il tuo profilo in «${o.league}» su Ognissanti FC è pronto, con le partite che hai già giocato.`
    : `Entra in «${o.league}» su Ognissanti FC: convocazioni, pagelle e la tua carta giocatore.`;
  const steps = [
    o.appLink ? `1. Scarica l'app: ${o.appLink}` : "1. Installa Ognissanti FC (se non hai l'invito, chiedimelo)",
    '2. Registrati',
    `3. Scrivi il codice ${formatCode(o.code)}`,
  ];
  return [intro, '', ...steps, ...(o.link ? ['', `Con l'app già installata basta toccare: ${o.link}`] : [])].join('\n');
}

export const shareInvite = (league: { name: string; app_link?: string | null }, code: string, guest?: string) =>
  shareText(inviteMessage({ league: league.name, code, guest, link: inviteLink(code), appLink: league.app_link }));
