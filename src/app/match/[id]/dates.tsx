import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { DateOptionsEditor, firstOptions, validOptions } from '@/components/match/DateOptionsEditor';
import { api, useAction } from '@/data/actions';
import { isPolling, useMatch } from '@/data/hooks';
import type { MatchDetail } from '@/data/queries';
import { count, fmtDay, fmtTime, joinNames } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { radius, useTheme } from '@/theme';
import { Button } from '@/ui/Button';
import { confirm } from '@/ui/dialog';
import { Empty, Loading, Skeleton, useToast } from '@/ui/feedback';
import { Icon } from '@/ui/icons';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

/** Sondaggio sulla data: ognuno dice quando puo', chi organizza sceglie. */
export default function Dates() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { canManage } = useCurrentLeague();
  const query = useMatch(id);
  const { data } = query;
  if (!data) return <Screen loading><Loading of={query}><Skeleton height={320} /></Loading></Screen>;
  if (isPolling(data.match)) return <Vote d={data} canManage={canManage} />;
  if (data.match.status === 'scheduled' && canManage) return <Propose d={data} />;
  return <Screen><Empty icon="calendarPlus" title="La data è decisa" body={`Si gioca ${fmtDay(data.match.starts_at).toLowerCase()} alle ${fmtTime(data.match.starts_at)}.`} action="Vai alla partita" onAction={() => router.back()} /></Screen>;
}

const same = (a: string, b: string) => new Date(a).getTime() === new Date(b).getTime();

function Vote({ d, canManage }: { d: MatchDetail; canManage: boolean }) {
  const { c } = useTheme();
  const { league, me } = useCurrentLeague();
  const { name } = useLeagueData();
  const toast = useToast();
  const m = d.match;
  const options = m.date_options!;
  const votes = d.dates ?? [];
  const mine = votes.find((v) => v.member_id === me.id);
  const [picks, setPicks] = useState<string[] | null>(null);
  const chosen = picks ?? options.filter((o) => mine?.picks.some((x) => same(x, o)));

  const save = useAction(() => api.voteDate(m.id, chosen), {
    leagueId: league.id,
    onSuccess: () => { toast(chosen.length ? 'Segnato' : 'Segnato: non puoi in nessuna'); router.back(); },
    onError: (e) => toast(e.message, 'error'),
  });
  const choose = useAction((date: string) => api.chooseDate(m.id, date), {
    leagueId: league.id,
    onSuccess: () => { toast('Data decisa, avvisati tutti'); router.back(); },
    onError: (e) => toast(e.message, 'error'),
  });
  const best = Math.max(...options.map((o) => votes.filter((v) => v.picks.some((x) => same(x, o))).length));

  return (
    <Screen refresh>
      <Text tone="dim">Segna tutte le date in cui puoi. {m.venue}.</Text>
      <View style={{ gap: 10 }}>
        {options.map((o, i) => {
          const on = chosen.some((x) => same(x, o));
          const who = votes.filter((v) => v.picks.some((x) => same(x, o))).map((v) => name(v.member_id)).sort((a, b) => a.localeCompare(b, 'it'));
          return (
            <View key={o} style={[styles.option, { backgroundColor: c.surface, borderColor: on ? c.good : 'transparent' }]}>
              <Pressable
                testID={`date-${i}`}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`${fmtDay(o)} alle ${fmtTime(o)}: ${on ? 'puoi' : 'non segnata'}`}
                onPress={() => { tick(); setPicks(on ? chosen.filter((x) => !same(x, o)) : [...chosen, o]); }}
                style={({ pressed }) => [styles.head, pressed && { opacity: 0.6 }]}>
                <View style={[styles.box, { backgroundColor: on ? c.good : c.raised }]}>{on && <Icon name="check" size={18} color={c.onGood} />}</View>
                <View style={{ flex: 1 }}>
                  <Text v="strong">{fmtDay(o)} alle {fmtTime(o)}</Text>
                  <Text v="small" tone="dim">{who.length ? `${count(who.length, 'disponibile', 'disponibili')}: ${joinNames(who)}` : 'Ancora nessuno'}</Text>
                </View>
              </Pressable>
              {canManage && (
                <Button
                  small
                  testID={`choose-${i}`}
                  kind={best > 0 && who.length === best ? 'primary' : 'secondary'}
                  title="Si gioca questa"
                  busy={choose.busy}
                  onPress={() => confirm(`Si gioca ${fmtDay(o).toLowerCase()} alle ${fmtTime(o)}?`, 'Il sondaggio si chiude e avviso tutti: poi ognuno conferma se c\'è.', 'Conferma la data', () => choose.run(o), false)}
                />
              )}
            </View>
          );
        })}
      </View>
      <Button testID="save-dates" title={mine ? 'Aggiorna le mie date' : 'Manda le mie date'} kind={canManage && mine ? 'secondary' : 'primary'} busy={save.busy} disabled={!!mine && picks === null} onPress={() => save.run()} />
    </Screen>
  );
}

/** Metti ai voti la data di una partita gia' in calendario. */
function Propose({ d }: { d: MatchDetail }) {
  const { league } = useCurrentLeague();
  const toast = useToast();
  const [options, setOptions] = useState(() => firstOptions(new Date(d.match.starts_at).toISOString()));
  const send = useAction(() => api.setDatePoll(d.match.id, options), {
    leagueId: league.id,
    onSuccess: () => { toast('Sondaggio partito'); router.back(); },
    onError: (e) => toast(e.message, 'error'),
  });
  return (
    <Screen>
      <Text tone="dim">Proponi da due a quattro date: ognuno segna quando può e poi scegli tu.</Text>
      <DateOptionsEditor value={options} onChange={setOptions} />
      <Button testID="send-poll" title="Metti ai voti" busy={send.busy} disabled={!validOptions(options)} onPress={() => send.run()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  option: { borderRadius: radius.surface, borderWidth: 2, padding: 12, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 4 },
  box: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
