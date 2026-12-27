import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { supabase } from '@/lib/supabase';
import { refresh } from './actions';
import { keys } from './keys';

/**
 * Tiene aggiornata l'app quando qualcun altro cambia qualcosa. Il canale trasporta solo
 * l'avviso: i dati si rileggono dal database, che applica i permessi.
 */
export function useLiveUpdates(userId: string | undefined, leagueIds: string[]) {
  const qc = useQueryClient();
  const ids = leagueIds.join();

  useEffect(() => {
    if (!userId) return;
    let stop = false;
    const timers = new Map<string, ReturnType<typeof setTimeout>>();
    // piu' segnali ravvicinati (dieci amici che rispondono) = una sola rilettura
    const soon = (id: string, fn: () => void) => {
      clearTimeout(timers.get(id));
      timers.set(id, setTimeout(fn, 250));
    };
    const connect = async () => {
      await supabase.realtime.setAuth();
      if (stop) return;
      supabase
        .channel(`user:${userId}`, { config: { private: true } })
        .on('broadcast', { event: 'notification' }, () => soon('inbox', () => void qc.invalidateQueries({ queryKey: keys.inbox })))
        .subscribe();
      for (const id of ids ? ids.split(',') : []) {
        let first = true;
        supabase
          .channel(`league:${id}`, { config: { private: true } })
          .on('broadcast', { event: 'changed' }, () => soon(id, () => refresh(qc, id)))
          .subscribe((status) => {
            // dopo una riconnessione potremmo aver perso dei segnali
            if (status === 'SUBSCRIBED' && !first) refresh(qc, id);
            if (status === 'SUBSCRIBED') first = false;
          });
      }
    };
    void connect();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void qc.invalidateQueries();
    });
    return () => {
      stop = true;
      timers.forEach(clearTimeout);
      sub.remove();
      void supabase.removeAllChannels();
    };
  }, [qc, userId, ids]);
}
