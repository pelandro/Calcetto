import type { Session } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { keys } from '@/data/keys';
import { leaguesQuery, profileQuery, type LeagueEntry } from '@/data/queries';
import { useLiveUpdates } from '@/data/realtime';
import { permissionsOf } from '@/domain/permissions';
import type { Profile } from '@/domain/types';
import { persister } from '@/lib/query';
import { unregisterPush } from '@/lib/push';
import { AsyncStorage, forgetUserData } from '@/lib/storage';
import { supabase } from '@/lib/supabase';

interface SessionState {
  /** false finche' non sappiamo se c'e' una sessione salvata */
  ready: boolean;
  session: Session | null;
  profile: Profile | undefined;
  leagues: LeagueEntry[] | undefined;
  loadError: boolean;
  /** Lega che si sta guardando. */
  league: LeagueEntry | undefined;
  /** Come league, ma resta valorizzata mentre la navigazione esce da una lega appena lasciata. */
  lastLeague: LeagueEntry | undefined;
  selectLeague: (id: string) => void;
  signOut: () => Promise<void>;
}

const Ctx = createContext<SessionState | null>(null);
const ACTIVE = 'tt.league';

export function SessionProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const userId = session?.user.id;

  useEffect(() => {
    void AsyncStorage.getItem(ACTIVE).then(setActiveId);
    supabase.auth
      .getSession()
      .then(({ data }) => setSession(data.session))
      .catch((e) => console.warn('Sessione non recuperata', e))
      // qualunque cosa succeda l'app si apre: al massimo chiede di accedere
      .finally(() => setReady(true));
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === 'SIGNED_OUT') {
        // niente dati di un account visibili a quello dopo
        qc.clear();
        void persister.removeClient();
        void forgetUserData();
        setActiveId(null);
      }
    });
    return () => data.subscription.unsubscribe();
  }, [qc]);

  const profile = useQuery({ ...profileQuery(userId ?? ''), enabled: !!userId });
  const leagues = useQuery({ ...leaguesQuery(userId ?? ''), enabled: !!userId });
  const list = leagues.data;
  const league = userId ? (list?.find((l) => l.id === activeId) ?? list?.[0]) : undefined;
  const [lastLeague, setLastLeague] = useState(league);
  if (league && league !== lastLeague) setLastLeague(league);
  useLiveUpdates(userId, useMemo(() => (list ?? []).map((l) => l.id), [list]));

  const value = useMemo<SessionState>(
    () => ({
      ready,
      session,
      profile: userId ? profile.data : undefined,
      leagues: userId ? list : undefined,
      loadError: (profile.isError && !profile.data) || (leagues.isError && !list),
      league,
      lastLeague: league ?? lastLeague,
      selectLeague: (id) => {
        setActiveId(id);
        void AsyncStorage.setItem(ACTIVE, id);
      },
      signOut: async () => {
        await unregisterPush();
        await supabase.auth.signOut({ scope: 'local' });
      },
    }),
    [ready, session, userId, profile.data, profile.isError, list, leagues.isError, league, lastLeague],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession() {
  const s = useContext(Ctx);
  if (!s) throw new Error('SessionProvider mancante');
  return s;
}

/** Per le schermate dentro una lega: a quel punto lega e utente esistono sempre. */
export function useCurrentLeague() {
  const { lastLeague: league } = useSession();
  if (!league) throw new Error('Nessuna lega attiva');
  return { league, me: league.me, ...permissionsOf(league.me.role) };
}

export const invalidateProfile = (qc: ReturnType<typeof useQueryClient>) => qc.invalidateQueries({ queryKey: keys.profile });
