import { usePreventRemove } from 'expo-router';
import { confirm } from './dialog';

/**
 * Chi sta per uscire con modifiche non salvate viene avvisato. Restituisce la funzione da chiamare
 * appena si e' salvato, prima di cambiare schermata.
 */
export function useLeaveGuard(dirty: boolean) {
  const leave = usePreventRemove(dirty, ({ repeat }) => confirm('Uscire senza salvare?', 'Quello che hai cambiato si perde.', 'Esci senza salvare', repeat));
  return leave;
}
