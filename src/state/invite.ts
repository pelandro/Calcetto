import { Platform, Share } from 'react-native';
import { env } from '@/lib/env';
import { formatCode } from '@/lib/format';
import { AsyncStorage } from '@/lib/storage';

const KEY = 'tt.pending-invite';

/** Un invito aperto prima di avere un account aspetta la fine della registrazione. */
export const rememberInvite = (code: string) => AsyncStorage.setItem(KEY, code);
export const pendingInvite = () => AsyncStorage.getItem(KEY);
export const forgetInvite = () => AsyncStorage.removeItem(KEY);

export const inviteLink = (code: string) => (env.inviteHost ? `https://${env.inviteHost}/join/${code}` : `ognissanti://join/${code}`);

export function shareInvite(leagueName: string, code: string, guestName?: string) {
  const intro = guestName
    ? `${guestName}, il tuo profilo in «${leagueName}» su Ognissanti FC è pronto, con le partite che hai già giocato.`
    : `Entra in «${leagueName}» su Ognissanti FC: convocazioni, pagelle e la tua carta giocatore.`;
  const message = `${intro}\n\nCodice: ${formatCode(code)}\n${inviteLink(code)}`;
  if (Platform.OS === 'web') return navigator.clipboard?.writeText(message);
  return Share.share({ message });
}
