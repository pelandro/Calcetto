import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api, useAction } from '@/data/actions';
import { useMatch } from '@/data/hooks';
import { VOTE_PROMISE, visibilityOf } from '@/domain/permissions';
import { count, timeLeft } from '@/lib/format';
import { useNow } from '@/lib/now';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { useTheme } from '@/theme';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { Segmented } from '@/ui/controls';
import { confirm } from '@/ui/dialog';
import { Field, Labeled } from '@/ui/Field';
import { Loading, Skeleton, useToast } from '@/ui/feedback';
import { Icon } from '@/ui/icons';
import { Group, Row, Section } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

export default function Voting() {
  const { c } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { league, canGovern } = useCurrentLeague();
  const { member, name } = useLeagueData();
  const query = useMatch(id);
  const { data } = query;
  const toast = useToast();
  const [hours, setHours] = useState('24');
  const [voiding, setVoiding] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const now = useNow();
  const opts = (message: string) => ({ leagueId: league.id, onSuccess: () => { toast(message); setVoiding(null); setReason(''); }, onError: (e: Error) => toast(e.message, 'error') });
  const close = useAction(() => api.closeVoting(id), opts('Pagelle pubblicate'));
  const reopen = useAction(() => api.reopenVoting(id, Number(hours)), opts('Votazione aggiornata'));
  const voidBallot = useAction((voter: string) => api.voidBallot(id, voter, reason), opts('Scheda annullata'));

  if (!data) return <Screen loading><Loading of={query}><Skeleton height={300} /></Loading></Screen>;
  const m = data.match;
  const open = m.status === 'voting';
  const voters = data.voting.filter((v) => v.can_vote);
  const missing = voters.filter((v) => !v.done).length;
  const canCloseAt = m.voting_opened_at ? new Date(m.voting_opened_at).getTime() + league.voting_min_hours * 3_600_000 : 0;

  return (
    <Screen refresh>
      <Section title={open ? 'Votazione aperta' : 'Votazione chiusa'}>
        <Text tone="dim">
          {open
            ? `${missing ? `${missing === 1 ? 'Manca' : 'Mancano'} ${count(missing, 'scheda', 'schede')}. ` : ''}Si chiude da sola quando hanno votato tutti, o fra ${timeLeft(m.voting_closes_at!, now)}.`
            : 'Le pagelle sono pubblicate.'}
        </Text>
        {open && (
          <>
            <Button testID="close-voting" title="Chiudi e pubblica ora" busy={close.busy} disabled={canCloseAt > now} onPress={() => confirm('Chiudere la votazione?', missing ? `Chi non ha votato non potrà più farlo: ${voters.filter((v) => !v.done).map((v) => name(v.member_id)).join(', ')}.` : 'Le medie diventano visibili a tutti.', 'Chiudi e pubblica', () => close.run(), false)} />
            {canCloseAt > now && <Text v="small" tone="dim">Puoi chiuderla a mano fra {timeLeft(new Date(canCloseAt).toISOString(), now)}: tutti devono avere il tempo di votare.</Text>}
          </>
        )}
      </Section>

      <Section title="Chi ha votato">
        <Group>
          {voters.flatMap((v) => [
            <Row
              key={v.member_id}
              testID={`voter-${name(v.member_id)}`}
              left={<Avatar member={member(v.member_id)} size={36} />}
              title={name(v.member_id)}
              subtitle={v.done ? 'Ha votato' : 'Non ancora'}
              right={v.done ? <Icon name="check" color={c.accentInk} /> : undefined}
              onPress={open && canGovern && v.done ? () => { setReason(''); setVoiding(voiding === v.member_id ? null : v.member_id); } : undefined}
            />,
            voiding === v.member_id && (
              <View key={`${v.member_id}-annulla`} style={{ gap: 12, padding: 18, backgroundColor: c.bg }}>
                <Field label={`Perché annulli la scheda di ${name(v.member_id)}?`} testID="void-reason" value={reason} onChangeText={setReason} maxLength={160} hint="Resta scritto nel registro della lega e lo vede anche l'interessato." autoFocus />
                <Button testID="void-ballot" kind="danger" title="Annulla la scheda e fai rivotare" busy={voidBallot.busy} disabled={!reason.trim()} onPress={() => voidBallot.run(v.member_id)} />
              </View>
            ),
          ])}
        </Group>
        <Text v="small" tone="dim">Gli ospiti ricevono voti ma non votano. {VOTE_PROMISE[visibilityOf(m)]}{open && canGovern && voters.some((v) => v.done) ? ' Se una scheda è falsata, tocca chi l\'ha mandata per annullarla e farlo rivotare.' : ''}</Text>
      </Section>

      {canGovern && (
        <Section title={open ? 'Dai più tempo' : 'Riapri la votazione'}>
          <Labeled label="Per quanto" hint={open ? undefined : 'Le pagelle di questa partita tornano nascoste finché non si richiude. L\'operazione resta nel registro.'}>
            <Segmented value={hours} onChange={setHours} options={[{ value: '6', label: '6 ore' }, { value: '24', label: '24 ore' }, { value: '48', label: '48 ore' }]} />
          </Labeled>
          <Button testID="reopen" kind="secondary" title={open ? 'Sposta la scadenza' : 'Riapri'} busy={reopen.busy} onPress={() => reopen.run()} />
        </Section>
      )}
    </Screen>
  );
}
