import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { routeFor, syncPushToken } from '@/lib/push';
import { useSession } from './session';

/** Tocco su una notifica: passa alla lega giusta e apre la schermata giusta, anche ad app chiusa. */
export function usePushNavigation(enabled: boolean) {
  const { selectLeague } = useSession();
  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return;
    void syncPushToken();
    const open = (r: Notifications.NotificationResponse | null) => {
      if (!r) return;
      const d = r.notification.request.content.data ?? {};
      if (typeof d.leagueId === 'string') selectLeague(d.leagueId);
      router.push(routeFor({ kind: d.kind, match_id: d.matchId }) as never);
      Notifications.clearLastNotificationResponse();
    };
    open(Notifications.getLastNotificationResponse());
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
    // selectLeague cambia identita' a ogni render della sessione: qui serve solo la prima
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);
}
