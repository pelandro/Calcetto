import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

const MINUTE = 60_000;
const minute = () => Math.floor(Date.now() / MINUTE) * MINUTE;

const listeners = new Set<() => void>();
let stop: (() => void) | undefined;

function start() {
  let shown = minute();
  const check = () => {
    if (minute() === shown) return;
    shown = minute();
    listeners.forEach((l) => l());
  };
  const timer = setInterval(check, 10_000);
  // al ritorno nell'app possono essere passati giorni: si aggiorna subito
  const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
  return () => { clearInterval(timer); sub.remove(); };
}

/**
 * L'ora attuale, al minuto. Le schede restano aperte per giorni: senza, "Domani" resterebbe scritto
 * anche il giorno dopo e una partita finita non chiederebbe il risultato.
 */
export function useNow(): number {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      stop ??= start();
      return () => {
        listeners.delete(l);
        if (!listeners.size) { stop?.(); stop = undefined; }
      };
    },
    minute,
    minute,
  );
}
