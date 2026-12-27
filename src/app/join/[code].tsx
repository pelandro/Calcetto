import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { rememberInvite } from '@/state/invite';
import { useSession } from '@/state/session';

/** Apertura da link d'invito. Chi non ha ancora un account lo ritrova a registrazione finita. */
export default function JoinLink() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { session, profile } = useSession();
  const canJoin = !!session && !!profile?.onboarded_at;
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!canJoin) void rememberInvite(code).then(() => setSaved(true));
  }, [canJoin, code]);
  if (canJoin) return <Redirect href={{ pathname: '/league/join', params: { code } }} />;
  return saved ? <Redirect href="/" /> : null;
}
