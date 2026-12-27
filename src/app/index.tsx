import { Redirect } from 'expo-router';
import { useSession } from '@/state/session';

/** Porta d'ingresso: decide dove mandare in base a cio' che manca. */
export default function Entry() {
  const { session, profile, leagues } = useSession();
  if (!session) return <Redirect href="/welcome" />;
  if (!profile?.onboarded_at) return <Redirect href="/onboarding" />;
  if (!leagues?.length) return <Redirect href="/start" />;
  return <Redirect href="/home" />;
}
