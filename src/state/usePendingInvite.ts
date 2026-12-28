import { router } from 'expo-router';
import { useEffect } from 'react';
import { pendingInvite } from './invite';

/** Il link aperto prima di avere un account (o di essere entrati) si riprende appena si arriva a destinazione. */
export function usePendingInvite() {
  useEffect(() => {
    void pendingInvite().then((p) => p && router.push({ pathname: '/join/[code]', params: { code: p.code, m: p.match } }));
  }, []);
}
