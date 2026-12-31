import * as Clipboard from 'expo-clipboard';
import { router, Stack } from 'expo-router';
import { View } from 'react-native';
import { Ticket } from '@/components/Ticket';
import { api, useAction } from '@/data/actions';
import { canEditMember, MEMBER_ROLES, ROLE_LABEL } from '@/domain/permissions';
import type { Member } from '@/domain/types';
import { count, formatCode } from '@/lib/format';
import { shareInvite } from '@/state/invite';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { Avatar } from '@/ui/Avatar';
import { Button, IconButton } from '@/ui/Button';
import { confirm } from '@/ui/dialog';
import { useToast } from '@/ui/feedback';
import { Group, Row, Section } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

export default function LeagueSettings() {
  const { league, me, isAdmin, canGovern, canManage } = useCurrentLeague();
  const { active, members, seasons, season } = useLeagueData();
  const toast = useToast();
  const onError = (e: Error) => toast(e.message, 'error');
  const regenerate = useAction(() => api.regenerateCode(league.id), { leagueId: league.id, onSuccess: () => toast('Codice nuovo pronto'), onError });
  const leave = useAction(() => api.leaveLeague(league.id), { leagueId: league.id, onSuccess: () => { toast('Hai lasciato la lega'); router.dismissTo('/'); }, onError });

  const rank = (m: Member) => MEMBER_ROLES.findIndex((r) => r.role === m.role);
  const people = active.filter((m) => !m.is_guest).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'it'));
  const guests = active.filter((m) => m.is_guest);
  const removed = members.filter((m) => m.status === 'removed');
  const open = (m: Member) => (m.id === me.id || !canEditMember(me.role, m) ? router.push(`/player/${m.id}`) : router.push({ pathname: '/league/member', params: { id: m.id } }));

  return (
    <Screen refresh>
      <Stack.Screen options={{ title: canManage ? 'Gestione lega' : 'La lega' }} />
      <Ticket>
        <View style={{ gap: 14 }}>
          <View>
            <Text v="small" tone="dim">Codice d&apos;invito</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text testID="invite-code" selectable v="hero" style={{ flex: 1, fontSize: 36, lineHeight: 44, letterSpacing: 1 }} numberOfLines={1} adjustsFontSizeToFit>{formatCode(league.invite_code)}</Text>
              <IconButton icon="copy" label="Copia il codice" onPress={() => void Clipboard.setStringAsync(formatCode(league.invite_code)).then(() => toast('Codice copiato'))} />
            </View>
          </View>
          <Button testID="share-invite" icon="share" title="Invita nel gruppo" onPress={() => void shareInvite(league, league.invite_code)} />
          {canGovern && (
            <Button small kind="plain" style={{ marginVertical: -8 }} title="Cambia codice" busy={regenerate.busy} onPress={() => confirm('Cambiare il codice?', 'Quello vecchio smette di funzionare. Chi è già dentro resta dentro.', 'Cambia codice', () => regenerate.run())} />
          )}
        </View>
      </Ticket>

      <Section title="Giocatori" right={<Text v="small" tone="dim">{count(people.length, 'iscritto', 'iscritti')}</Text>}>
        <Group>
          {people.map((m) => <Row key={m.id} testID={`member-${m.name}`} left={<Avatar member={m} size={38} />} title={m.id === me.id ? `${m.name} (tu)` : m.name} subtitle={m.shirt_number != null ? `Maglia ${m.shirt_number}` : undefined} value={m.role === 'member' ? undefined : ROLE_LABEL[m.role]} onPress={() => open(m)} />)}
        </Group>
        {canGovern && <Text v="small" tone="dim">Tocca un nome per {isAdmin ? 'cambiare il ruolo o ' : ''}togliere qualcuno dalla lega.</Text>}
      </Section>

      <Section title="Ospiti">
        {guests.length > 0 && <Group>{guests.map((m) => <Row key={m.id} testID={`guest-${m.name}`} left={<Avatar member={m} size={38} />} title={m.name} subtitle={m.shirt_number != null ? `Senza account, maglia ${m.shirt_number}` : 'Senza account'} onPress={() => open(m)} />)}</Group>}
        {canManage ? (
          <Button testID="add-guest" kind="secondary" icon="userPlus" title="Aggiungi un ospite" onPress={() => router.push('/league/member')} />
        ) : (
          !guests.length && <Text tone="dim">Nessun ospite.</Text>
        )}
      </Section>

      {canGovern && removed.length > 0 && (
        <Section title="Rimossi">
          <Group>{removed.map((m) => <Row key={m.id} left={<Avatar member={m} size={38} />} title={m.name} onPress={() => open(m)} />)}</Group>
        </Section>
      )}

      <Group>
        {isAdmin && <Row testID="go-rules" icon="settings" title="Regole" subtitle="Voti, pagelle, link della lega" onPress={() => router.push('/league/rules')} />}
        <Row testID="go-seasons" icon="trophy" title="Stagioni" subtitle={season ? `In corso ${season.name}${seasons.length > 1 ? `, ${count(seasons.length - 1, 'archiviata', 'archiviate')}` : ''}` : undefined} onPress={() => router.push('/league/seasons')} />
        <Row testID="go-money" icon="wallet" title="Conti" subtitle="Chi deve ancora pagare la quota" onPress={() => router.push('/league/money')} />
        <Row testID="go-log" icon="history" title="Registro modifiche" subtitle="Correzioni, riaperture, permessi" onPress={() => router.push('/league/log')} />
        <Row testID="leave" icon="logout" danger chevron={false} title="Lascia la lega" onPress={() => confirm('Lasciare la lega?', 'Le partite che hai giocato restano nello storico. Puoi rientrare con il codice.', 'Lascia', () => leave.run())} />
      </Group>
      <Section title="Altre leghe">
        <Group>
          <Row testID="join-league" icon="users" title="Entra in un'altra lega" onPress={() => router.push('/league/join')} />
          <Row testID="new-league" icon="plus" title="Crea un'altra lega" onPress={() => router.push('/league/new')} />
        </Group>
      </Section>
    </Screen>
  );
}
