import { Platform, Share } from 'react-native';

/** Manda un testo al gruppo. Sul web, che serve solo per le prove, finisce negli appunti. */
export function shareText(message: string) {
  if (Platform.OS === 'web') return navigator.clipboard?.writeText(message);
  return Share.share({ message }).catch(() => {});
}
