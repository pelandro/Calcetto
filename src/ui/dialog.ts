import { Alert, Platform } from 'react-native';

/** Conferma nativa per azioni che pesano. */
export function confirm(title: string, message: string, action: string, onConfirm: () => void, destructive = true) {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    // "Annulla" accanto a "Annulla la partita" farebbe sbagliare tasto
    { text: action.startsWith('Annulla') ? 'Indietro' : 'Annulla', style: 'cancel' },
    { text: action, style: destructive ? 'destructive' : 'default', onPress: onConfirm },
  ]);
}
