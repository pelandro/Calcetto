import { useMutation } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, View } from 'react-native';
import { RSVP_LABEL } from '@/components/match/Rsvp';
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
import { Skeleton, useToast } from '@/ui/feedback';
import { Icon, type IconName } from '@/ui/icons';
import { Group } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

const OPTIONS: { value: Rsvp; icon?: IconName; text?: string }[] = [{ value: 'going', icon: 'check' }, { value: 'maybe', text: '?' }, { value: 'out', icon: 'close' }];

/** Chi organizza segna le risposte arrivate a voce, e quelle degli ospiti. */
export default function Roster() {
  const { c } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { league } = useCurrentLeague();
  const { active } = useLeagueData();
  const { data } = useMatch(id);
  const toast = useToast();
  // stessa coda delle risposte personali: si possono segnare dieci amici di fila, anche senza rete
  const set = useMutation<unknown, AppError, RsvpVars>({ mutationKey: RSVP, onError: (e) => toast(e.message, 'error') });
  if (!data) return <Screen><Skeleton height={400} /></Screen>;
  const answer = new Map(data.roster.map((r) => [r.member_id, r]));
  return (
    <Screen refresh>
      <Text tone="dim">Segna qui chi ti ha risposto a voce. Gli ospiti sono giocatori senza account: presenze, gol e voti contano lo stesso.</Text>
      <Group>
        {active.map((m) => {
          const r = answer.get(m.id);
          return (
            <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 14, paddingRight: 8, minHeight: 62 }}>
              <Avatar member={m} size={38} />
              <View style={{ flex: 1 }}>
                <Text v="strong" numberOfLines={1}>{m.name}</Text>
                <Text v="small" tone="dim" numberOfLines={1}>{r?.waitlisted ? 'In lista d\'attesa' : r?.response ? RSVP_LABEL[r.response] : 'Nessuna risposta'}{m.is_guest ? ', ospite' : ''}</Text>
              </View>
              {OPTIONS.map((o) => {
                const on = r?.response === o.value;
                const ink = on ? c.onAccent : c.dim;
                return (
                  <Pressable
                    key={o.value}
                    testID={`set-${o.value}-${m.name}`}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={`${m.name}: ${RSVP_LABEL[o.value]}`}
                    onPress={() => { tick(); set.mutate({ leagueId: league.id, matchId: id, memberId: m.id, response: o.value, onBehalf: true }); }}
                    style={({ pressed }) => [{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? (o.value === 'out' ? c.warm : c.accent) : c.raised }, pressed && { opacity: 0.6 }]}>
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
