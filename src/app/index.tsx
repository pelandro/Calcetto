import { router, usePathname, type Href } from 'expo-router';
import { useEffect } from 'react';
import { useSession } from '@/state/session';

/** Porta d'ingresso: decide dove mandare in base a cio' che manca. */
export default function Entry() {
  const { session, profile, leagues } = useSession();
  const here = usePathname() === '/';
  const href: Href = !session ? '/welcome' : !profile?.onboarded_at ? '/onboarding' : !leagues?.length ? '/start' : '/home';
  useEffect(() => {
    if (!here) return;
    // un giro dopo: le schermate protette appena sbloccate devono prima entrare nello stack
    const t = setTimeout(() => router.replace(href), 0);
    return () => clearTimeout(t);
  }, [here, href]);
  return null;
}
