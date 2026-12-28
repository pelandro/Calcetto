import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AsyncStorage } from '@/lib/storage';

/** Cose gia' viste su questo telefono (le pagelle appena uscite). Si cancellano uscendo dall'account. */
const key = (what: string) => `tt.seen.${what}`;

export const markSeen = (what: string) => AsyncStorage.setItem(key(what), '1');

/** `undefined` finche' non si e' letto: cosi' un avviso gia' visto non lampeggia. Si rilegge tornando sulla schermata. */
export function useSeen(what: string): boolean | undefined {
  const [state, setState] = useState<{ what: string; seen: boolean }>();
  useFocusEffect(
    useCallback(() => {
      let on = true;
      void AsyncStorage.getItem(key(what)).then((v) => on && setState({ what, seen: !!v }));
      return () => { on = false; };
    }, [what]),
  );
  return state?.what === what ? state.seen : undefined;
}
