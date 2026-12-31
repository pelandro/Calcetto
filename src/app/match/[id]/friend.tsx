import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { RsvpButtons } from '@/components/match/Rsvp';
import { api, useAction } from '@/data/actions';
import { useMatch } from '@/data/hooks';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { Button, IconButton } from '@/ui/Button';
import { Chip } from '@/ui/controls';
import { Field, Labeled } from '@/ui/Field';
import { useToast } from '@/ui/feedback';
import { Group, Row } from '@/ui/List';
import { Avatar } from '@/ui/Avatar';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

/** «Porto un amico»: chiunque della lega aggiunge un posto, che vale come una sua conferma. */
export default function Friend() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { league, me, canManage } = useCurrentLeague();
  const { active, member, name } = useLeagueData();
  const { data } = useMatch(id);
  const toast = useToast();
  const [text, setText] = useState('');
  const bring = useAction((who: string) => api.bringFriend(id, who), {
    leagueId: league.id,
    onSuccess: (_member, [who]) => { setText(''); toast(`${who.trim()} è in lista`); },
    onError: (e) => toast(e.message, 'error'),
  });
  const remove = useAction((friend: string) => api.removeFriend(id, friend), {
    leagueId: league.id,
    onSuccess: () => toast('Tolto dalla lista'),
    onError: (e) => toast(e.message, 'error'),
  });

  const going = new Set((data?.roster ?? []).filter((r) => r.response === 'going').map((r) => r.member_id));
  // chi e' gia' venuto come ospite si riaggiunge con un tocco
  const known = active.filter((p) => p.is_guest && !going.has(p.id));
  const brought = (data?.roster ?? []).filter((r) => r.brought_by && r.response === 'going' && (r.brought_by === me.id || canManage));
  // chi porta qualcuno spesso si dimentica di dire se viene: la domanda resta finche' si e' qui
  const mine = data?.roster.find((r) => r.member_id === me.id)?.response ?? null;
  const [ask, setAsk] = useState(false);
  if (data?.match.status === 'scheduled' && !data.match.date_options?.length && !mine && !ask) setAsk(true);

  return (
    <Sheet title="Porto un amico">
      {ask && <Labeled label="E tu ci sei?"><RsvpButtons matchId={id} value={mine} /></Labeled>}
      <Field label="Come si chiama" testID="friend-name" value={text} onChangeText={setText} maxLength={24} autoCapitalize="words" autoCorrect={false} placeholder="Nome o soprannome" returnKeyType="done" onSubmitEditing={() => text.trim() && bring.run(text)} />
      {known.length > 0 && (
        <Labeled label="Già venuti">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {known.slice(0, 8).map((p) => <Chip key={p.id} testID={`friend-${p.name}`} label={p.name} on={false} onPress={() => bring.run(p.name)} />)}
          </View>
        </Labeled>
      )}
      <Button testID="friend-add" title="Aggiungilo alla partita" busy={bring.busy} disabled={!text.trim()} onPress={() => bring.run(text)} />
      {brought.length > 0 && (
        <Group>
          {brought.map((r) => (
            <Row
              key={r.member_id}
              left={<Avatar member={member(r.member_id)} size={34} />}
              title={name(r.member_id)}
              subtitle={r.brought_by === me.id ? 'Lo porti tu' : `Lo porta ${name(r.brought_by!)}`}
              right={<IconButton testID={`friend-remove-${name(r.member_id)}`} icon="close" label={`Togli ${name(r.member_id)}`} disabled={remove.busy} onPress={() => remove.run(r.member_id)} />}
            />
          ))}
        </Group>
      )}
      <Text v="small" tone="dim">Conta come un posto. Gioca senza account: se poi scarica l&apos;app, chi amministra può passargli lo storico.</Text>
    </Sheet>
  );
}
