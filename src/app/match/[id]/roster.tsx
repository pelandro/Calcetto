import { useMutation } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { RSVP, type RsvpVars } from '@/data/actions';
import { useMatch } from '@/data/hooks';
import type { Rsvp } from '@/domain/types';
import type { AppError } from '@/lib/errors';
import { tick } from '@/lib/haptics';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { useTheme } from '@/theme';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { Loading, Skeleton, useToast } from '@/ui/feedback';
import { Icon, type IconName } from '@/ui/icons';
import { Group } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

const OPTIONS: { value: Rsvp; icon?: IconName; text?: string }[] = [{ value: 'going', icon: 'check' }, { value: 'maybe', text: '?' }, { value: 'out', icon: 'close' }];

/** La stessa risposta, detta di un altro. */
const THEIRS: Record<Rsvp, string> = { going: 'C\'è', maybe: 'Forse', out: 'Non c\'è' };

/** Chi organizza segna le risposte arrivate a voce, e quelle degli ospiti. */
export default function Roster() {
  const { c } = useTheme();
  const narrow = useWindowDimensions().width < 360;
  const { id } = useLocalSearchParams<{ id: string }>();
  const { league } = useCurrentLeague();
  const { active } = useLeagueData();
  const query = useMatch(id);
  const { data } = query;
  const toast = useToast();
  // stessa coda delle risposte personali: si possono segnare dieci amici di fila, anche senza rete
  const set = useMutation<unknown, AppError, RsvpVars>({ mutationKey: RSVP, onError: (e) => toast(e.message, 'error') });
  if (!data) return <Screen loading><Loading of={query}><Skeleton height={400} /></Loading></Screen>;
  const answer = new Map(data.roster.map((r) => [r.member_id, r]));
  return (
    <Screen refresh>
      <Text tone="dim">Segna qui chi ti ha risposto a voce. Gli ospiti sono giocatori senza account: presenze, gol e voti contano lo stesso.</Text>
      <Group>
        {active.map((m) => {
          const r = answer.get(m.id);
          return (
            <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: narrow ? 6 : 10, paddingLeft: 18, paddingRight: 10, minHeight: 62 }}>
              {!narrow && <Avatar member={m} size={38} />}
              <View style={{ flex: 1 }}>
                <Text v="strong" numberOfLines={2}>{m.name}</Text>
                <Text v="small" tone="dim" numberOfLines={2}>{[m.is_guest && 'Ospite', r?.waitlisted ? 'in attesa' : r?.response ? THEIRS[r.response] : !m.is_guest && 'Nessuna risposta'].filter(Boolean).join(', ').replace(/^./, (x) => x.toUpperCase())}</Text>
              </View>
              {OPTIONS.map((o) => {
                const on = r?.response === o.value;
                const ink = !on ? c.dim : o.value === 'going' ? c.onGood : c.bg;
                return (
                  <Pressable
                    key={o.value}
                    testID={`set-${o.value}-${m.name}`}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={`${m.name}: ${THEIRS[o.value]}`}
                    onPress={() => { tick(); set.mutate({ leagueId: league.id, matchId: id, memberId: m.id, response: o.value, onBehalf: true }); }}
                    style={({ pressed }) => [{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? { going: c.good, maybe: c.text, out: c.warm }[o.value] : c.raised }, pressed && { opacity: 0.6 }]}>
                    {o.icon ? <Icon name={o.icon} size={20} color={ink} /> : <Text v="label" style={{ color: ink }}>{o.text}</Text>}
                  </Pressable>
                );
              })}
            </View>
          );
        })}
      </Group>
      <Button kind="secondary" icon="userPlus" title="Aggiungi un ospite" onPress={() => router.push('/league/member')} />
    </Screen>
  );
}
