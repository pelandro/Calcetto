import { router } from 'expo-router';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { ShirtScore } from '@/components/match/Score';
import { api, useAction } from '@/data/actions';
import { useMatch } from '@/data/hooks';
import { count, fmtDay, timeLeft } from '@/lib/format';
import { useNow } from '@/lib/now';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { radius, useTheme } from '@/theme';
import { AvatarStack } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { useToast } from '@/ui/feedback';
import { Text } from '@/ui/Text';

/** Finita la partita la prima cosa da fare e' votare: finche' manca la tua scheda questo sta sopra a tutto il resto. */
export function VoteCall({ matchId, missing, closesAt }: { matchId: string; missing: number; closesAt: string }) {
  const { c } = useTheme();
  const { member } = useLeagueData();
  const { data } = useMatch(matchId);
  const { league } = useCurrentLeague();
  const toast = useToast();
  const skip = useAction(() => api.skipVote(matchId, true), { leagueId: league.id, onSuccess: () => toast('Va bene, stavolta passi'), onError: (e) => toast(e.message, 'error') });
  const now = useNow();
  const narrow = useWindowDimensions().width < 360;
  const left = `Hai ancora ${timeLeft(closesAt, now)}`;
  const mates = (data?.voting ?? []).filter((v) => v.i_must_vote).map((v) => member(v.member_id));
  return (
    <View style={{ gap: 4 }}>
    <Pressable
      testID="todo-vote"
      accessibilityRole="button"
      accessibilityLabel={`Fai le pagelle. ${count(missing, 'compagno', 'compagni')} da votare. ${left}`}
      onPress={() => router.push(`/match/${matchId}/vote`)}
      style={({ pressed }) => [styles.call, { backgroundColor: c.accent }, pressed && { opacity: 0.88 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text v={narrow ? 'heading' : 'title'} tone="onAccent" numberOfLines={2}>Com&apos;è andata?</Text>
          <Text v="small" tone="onAccent">{data ? `${fmtDay(data.match.starts_at)}. ` : ''}{left}.</Text>
        </View>
        {data && <ShirtScore match={data.match} width={narrow ? 50 : 64} />}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {mates.length > 0 && <AvatarStack members={mates} max={5} size={34} ground={c.accent} />}
        <Text v="smallStrong" tone="onAccent" style={{ flex: 1 }}>{missing === 1 ? 'aspetta il tuo voto' : 'aspettano il tuo voto'}</Text>
      </View>
      <View style={[styles.action, { backgroundColor: c.primary }]}><Text v="strong" tone="onPrimary">Fai le pagelle</Text></View>
    </Pressable>
    {/* le pagelle sono un piacere, non un compito: si puo' dire di no e il riquadro sparisce */}
    <Button testID="skip-vote-home" small kind="plain" title="Stavolta non voto" busy={skip.busy} onPress={() => skip.run()} />
    </View>
  );
}

const styles = StyleSheet.create({
  call: { borderRadius: radius.surface, padding: 20, gap: 18 },
  action: { minHeight: 52, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
