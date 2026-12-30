import { useQuery } from '@tanstack/react-query';
import { Linking } from 'react-native';
import { api, useAction } from '@/data/actions';
import { debtsQuery } from '@/data/queries';
import { debtsMessage } from '@/domain/messages';
import { count } from '@/lib/format';
import { fmtEuro } from '@/lib/money';
import { shareText } from '@/lib/share';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { confirm } from '@/ui/dialog';
import { Empty, Loading, Skeleton, useToast } from '@/ui/feedback';
import { Group, Row, Section } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

/** Chi deve ancora pagare, sommando tutte le partite giocate con una quota. */
export default function LeagueMoney() {
  const { league, me, canManage } = useCurrentLeague();
  const { member, name } = useLeagueData();
  const query = useQuery(debtsQuery(league.id));
  const toast = useToast();
  const settle = useAction((id: string) => api.settle(id), { leagueId: league.id, onSuccess: () => toast('Conto saldato'), onError: (e) => toast(e.message, 'error') });
  const debts = query.data;
  if (!debts) return <Screen loading><Loading of={query}><Skeleton height={300} /></Loading></Screen>;
  if (!debts.length) {
    return <Screen refresh><Empty icon="wallet" title="Nessun conto in sospeso" body={canManage ? 'Quando una partita giocata ha una quota, qui trovi chi deve ancora pagarla.' : 'Tutti hanno pagato le quote delle partite giocate.'} /></Screen>;
  }
  const mine = debts.find((d) => d.member_id === me.id);
  return (
    <Screen refresh>
      {mine && league.pay_link && <Button testID="pay-debt" title={`Paga ${fmtEuro(mine.cents)}`} onPress={() => void Linking.openURL(league.pay_link!).catch(() => toast('Non riesco ad aprire il link di pagamento', 'error'))} />}
      <Section title={`Mancano ${fmtEuro(debts.reduce((n, d) => n + d.cents, 0))}`}>
        <Group>
          {debts.map((d) => (
            <Row
              key={d.member_id}
              testID={`debt-${name(d.member_id)}`}
              left={<Avatar member={member(d.member_id)} size={38} />}
              title={name(d.member_id)}
              subtitle={count(d.matches, 'partita', 'partite')}
              value={fmtEuro(d.cents)}
              chevron={false}
              onPress={canManage ? () => confirm(`${name(d.member_id)} ha pagato ${fmtEuro(d.cents)}?`, `Salda ${d.matches === 1 ? 'la partita' : `le ${d.matches} partite`} in sospeso.`, 'Ha pagato', () => settle.run(d.member_id), false) : undefined}
            />
          ))}
        </Group>
        {canManage && <Text v="small" tone="dim">Tocca un nome quando ha saldato tutto. Per una partita sola, aprila e tocca Quota.</Text>}
      </Section>
      {canManage && <Button testID="share-debts" kind="secondary" icon="share" title="Manda il promemoria nel gruppo" onPress={() => void shareText(debtsMessage(league.name, debts, name, league.pay_link))} />}
    </Screen>
  );
}
