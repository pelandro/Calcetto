import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { forgetInvite, rememberInvite } from '@/state/invite';
import { useSession } from '@/state/session';

/**
 * Apertura da un link: l'invito nella lega, o una convocazione (`?m=` porta la partita).
 * Chi e' gia' dentro va dritto alla partita; chi non ha ancora un account ritrova tutto a registrazione finita.
 */
export default function JoinLink() {
  const { code, m } = useLocalSearchParams<{ code: string; m?: string }>();
  const { session, profile, leagues, selectLeague } = useSession();
  const canJoin = !!session && !!profile?.onboarded_at;
  const plain = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const mine = canJoin ? leagues?.find((l) => l.invite_code === plain) : undefined;
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!canJoin) void rememberInvite(code, m).then(() => setSaved(true));
    else void forgetInvite();
  }, [canJoin, code, m]);

  useEffect(() => {
    if (!mine) return;
    selectLeague(mine.id);
    // prima le schede, poi la partita: cosi' «indietro» porta in Home
    router.replace('/home');
    if (m) router.push(`/match/${m}`);
    // selectLeague cambia identita' a ogni render della sessione: si passa di qui una volta sola
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mine?.id, m]);

  if (mine) return null;
  if (canJoin) return <Redirect href={{ pathname: '/league/join', params: { code, m } }} />;
  return saved ? <Redirect href="/" /> : null;
}
