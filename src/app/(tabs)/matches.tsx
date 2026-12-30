import { router } from 'expo-router';
import { useState } from 'react';
import { MatchRow } from '@/components/match/MatchRow';
import { isOver, useUpcomingAttendance } from '@/data/hooks';
import type { Match } from '@/domain/types';
import { useNow } from '@/lib/now';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { Button } from '@/ui/Button';
import { Empty, Loading, Skeleton } from '@/ui/feedback';
import { Group, Section } from '@/ui/List';
import { Screen } from '@/ui/Screen';

const monthName = new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric' });

export default function Matches() {
  const { canManage } = useCurrentLeague();
  const { matches, loading, essential } = useLeagueData();
  const attendanceOf = useUpcomingAttendance();
  const now = useNow();
  const [all, setAll] = useState(false);

  const upcoming = matches.filter((m) => !isOver(m, now) && m.status !== 'closed' && m.status !== 'voting').sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const past = matches.filter((m) => !upcoming.includes(m));
  const months = groupByMonth(all ? past : past.slice(0, 30));

  return (
    <Screen
      loading={loading}
      refresh
      title="Partite"
      actions={canManage && <Button testID="new-match" small icon="plus" title="Organizza" onPress={() => router.push('/match/new')} />}>
      {loading ? (
        <Loading of={essential}><Skeleton height={180} /><Skeleton height={320} /></Loading>
      ) : (
        <>
          <Section title="In programma">
            {upcoming.length ? (
              <Group>{upcoming.map((m) => <MatchRow key={m.id} match={m} who={attendanceOf(m.id)} />)}</Group>
            ) : (
              <Empty icon="calendarPlus" title="Il calendario è vuoto" body={canManage ? 'Puoi anche far ripetere la partita ogni settimana, così non ci pensi più.' : 'La prossima partita comparirà qui.'} />
            )}
          </Section>
          {months.map(([name, list]) => (
            <Section key={name} title={name}>
              <Group>{list.map((m) => <MatchRow key={m.id} match={m} />)}</Group>
            </Section>
          ))}
          {!all && past.length > 30 && <Button kind="secondary" title="Mostra le più vecchie" onPress={() => setAll(true)} />}
        </>
      )}
    </Screen>
  );
}

function groupByMonth(list: Match[]): [string, Match[]][] {
  const out = new Map<string, Match[]>();
  for (const m of list) {
    const k = monthName.format(new Date(m.starts_at));
    const key = k.charAt(0).toUpperCase() + k.slice(1);
    out.set(key, [...(out.get(key) ?? []), m]);
  }
  return [...out];
}
