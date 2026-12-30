import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { api, useAction, useSetPaid } from '@/data/actions';
import { payersOf, useMatch } from '@/data/hooks';
import type { MatchDetail } from '@/data/queries';
import { fmtDay } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { fmtEuro, parseEuro } from '@/lib/money';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { useTheme } from '@/theme';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { Loading, Skeleton, useToast } from '@/ui/feedback';
import { Icon } from '@/ui/icons';
import { Group, Row, Section } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

/** La quota della partita e chi l'ha pagata. Tutti guardano, chi organizza tocca. */
export default function Money() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { canManage } = useCurrentLeague();
  const query = useMatch(id);
  if (!query.data) return <Screen loading><Loading of={query}><Skeleton height={400} /></Loading></Screen>;
  const d = query.data;
  return (
    <Screen refresh>
      {canManage ? <Fee key={d.match.fee_cents} d={d} /> : (
        <Section title={d.match.fee_cents ? `${fmtEuro(d.match.fee_cents)} a testa` : 'Nessuna quota'}>
          <Text tone="dim">{fmtDay(d.match.starts_at)}, {d.match.venue}. I pagamenti li segna chi organizza.</Text>
        </Section>
      )}
      {d.match.fee_cents !== null && <Payers d={d} fee={d.match.fee_cents} />}
      <Group><Row testID="go-debts" icon="wallet" title="Conti della lega" subtitle="Chi deve ancora pagare" onPress={() => router.push('/league/money')} /></Group>
    </Screen>
  );
}

function Fee({ d }: { d: MatchDetail }) {
  const { league } = useCurrentLeague();
  const toast = useToast();
  const before = d.match.fee_cents;
  const [text, setText] = useState(before ? fmtEuro(before).replace(' €', '') : '');
  const cents = parseEuro(text);
  const save = useAction(() => api.setFee(d.match.id, cents ?? null), {
    leagueId: league.id,
    onSuccess: () => toast(cents ? 'Quota salvata' : 'Quota tolta'),
    onError: (e) => toast(e.message, 'error'),
  });
  return (
    <View style={{ gap: 14 }}>
      <Field label="Quota a testa in euro" testID="fee" value={text} onChangeText={setText} keyboardType="decimal-pad" maxLength={6} placeholder="Per esempio 6" error={cents === undefined ? 'Scrivi un importo, per esempio 6 oppure 6,50.' : undefined} hint={before ? undefined : 'I soldi passano di mano come sempre: qui tieni solo il conto di chi ha pagato.'} />
      {cents !== before && <Button testID="save-fee" title={cents === null ? 'Togli la quota' : 'Salva la quota'} busy={save.busy} disabled={cents === undefined} onPress={() => save.run()} />}
    </View>
  );
}

function Payers({ d, fee }: { d: MatchDetail; fee: number }) {
  const { c } = useTheme();
  const { league, canManage } = useCurrentLeague();
  const { member, name } = useLeagueData();
  const toast = useToast();
  const setPaid = useSetPaid(league.id, d.match.id, (e) => toast(e.message, 'error'));
  const payers = payersOf(d).sort((a, b) => name(a.member_id).localeCompare(name(b.member_id), 'it'));
  const missing = payers.filter((r) => !r.paid_at);
  if (!payers.length) return <Text tone="dim">Qui compare chi conferma la presenza.</Text>;
  return (
    <Section title="Chi ha pagato" right={<Text tone="dim">{fmtEuro((payers.length - missing.length) * fee)} su {fmtEuro(payers.length * fee)}</Text>}>
      <Group>
        {payers.map((r) => {
          const row = (
            <>
              <Avatar member={member(r.member_id)} size={38} />
              <Text v="strong" numberOfLines={1} style={{ flex: 1 }}>{name(r.member_id)}</Text>
              <Text v="small" tone="dim">{r.paid_at ? 'Pagato' : 'Da pagare'}</Text>
              <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: r.paid_at ? c.good : c.raised }}>
                {r.paid_at && <Icon name="check" size={17} color={c.onGood} />}
              </View>
            </>
          );
          const style = { flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 60, paddingHorizontal: 18 } as const;
          return canManage ? (
            <Pressable
              key={r.member_id}
              testID={`paid-${name(r.member_id)}`}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: !!r.paid_at }}
              accessibilityLabel={`${name(r.member_id)} ha pagato`}
              onPress={() => { tick(); setPaid({ ids: [r.member_id], paid: !r.paid_at }); }}
              style={({ pressed }) => [style, pressed && { backgroundColor: c.raised }]}>
              {row}
            </Pressable>
          ) : <View key={r.member_id} style={style}>{row}</View>;
        })}
      </Group>
      {canManage && missing.length > 1 && <Button testID="paid-all" kind="secondary" icon="check" title="Hanno pagato tutti" onPress={() => setPaid({ ids: missing.map((r) => r.member_id), paid: true })} />}
    </Section>
  );
}
