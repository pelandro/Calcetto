import type { RealtimeChannel } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { supabase } from '@/lib/supabase';
import { refresh, refreshAll } from './actions';
import { keys, keysFor } from './keys';

/** Chiusura dei canali precedenti: se si riapre prima che finisca, si porta via anche quelli nuovi. */
let closing: Promise<unknown> = Promise.resolve();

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
    const open: RealtimeChannel[] = [];
    const timers = new Map<string, ReturnType<typeof setTimeout>>();
    // piu' segnali ravvicinati (dieci amici che rispondono) = una sola rilettura
    const soon = (id: string, fn: () => void) => {
      clearTimeout(timers.get(id));
      timers.set(id, setTimeout(fn, 250));
    };
    // nell'attesa i segnali si sommano: si rilegge una volta sola tutto cio' che hanno toccato
    const touched = new Map<string, readonly string[]>();
    const changed = (league: string, { scope, match_id }: { scope?: string; match_id?: string | null }) => {
      for (const k of keysFor(league, scope, match_id)) touched.set(k.join(), k);
      soon('league', () => {
        touched.forEach((queryKey) => void qc.invalidateQueries({ queryKey }));
        touched.clear();
      });
    };
    const connect = async () => {
      await closing;
      await supabase.realtime.setAuth();
      if (stop) return;
      open.push(
        supabase
          .channel(`user:${userId}`, { config: { private: true } })
          .on('broadcast', { event: 'notification' }, () => soon('inbox', () => void qc.invalidateQueries({ queryKey: keys.inbox })))
          .subscribe(),
      );
      for (const id of ids ? ids.split(',') : []) {
        open.push(
          supabase
            .channel(`league:${id}`, { config: { private: true } })
            .on('broadcast', { event: 'changed' }, (m) => changed(id, (m.payload ?? {}) as { scope?: string }))
            // a ogni aggancio, anche il primo: fra la lettura dei dati e l'ascolto puo' essere cambiato qualcosa
            .subscribe((status) => status === 'SUBSCRIBED' && refresh(qc, id)),
        );
      }
    };
    // senza aggiornamenti dal vivo l'app funziona lo stesso: rilegge quando la si riapre
    connect().catch((e) => console.warn('Aggiornamenti dal vivo non disponibili', e));
    // una tendina o una richiesta di permesso non bastano: si rilegge solo dopo essere stati via davvero
    let away = false;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') away = true;
      if (s === 'active' && away) {
        away = false;
        void refreshAll(qc);
      }
    });
    return () => {
      stop = true;
      timers.forEach(clearTimeout);
      sub.remove();
      closing = Promise.allSettled(open.map((ch) => supabase.removeChannel(ch)));
    };
  }, [qc, userId, ids]);
}
