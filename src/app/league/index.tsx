import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Ticket } from '@/components/Ticket';
import { api, useAction } from '@/data/actions';
import { canEditMember, MEMBER_ROLES, ROLE_LABEL } from '@/domain/permissions';
import type { Member, VoteVisibility } from '@/domain/types';
import { count, formatCode } from '@/lib/format';
import { shareInvite } from '@/state/invite';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { Avatar } from '@/ui/Avatar';
import { Button, IconButton } from '@/ui/Button';
import { Segmented, Stepper } from '@/ui/controls';
import { confirm } from '@/ui/dialog';
import { Field, Labeled } from '@/ui/Field';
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
      <Ticket>
        <View style={{ gap: 14 }}>
          <View>
            <Text v="small" tone="dim">Codice d&apos;invito</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text testID="invite-code" selectable v="hero" style={{ flex: 1, fontSize: 36, lineHeight: 44, letterSpacing: 1 }} numberOfLines={1} adjustsFontSizeToFit>{formatCode(league.invite_code)}</Text>
              <IconButton icon="copy" label="Copia il codice" onPress={() => void Clipboard.setStringAsync(formatCode(league.invite_code)).then(() => toast('Codice copiato'))} />
            </View>
          </View>
          <Button testID="share-invite" icon="share" title="Invita nel gruppo" onPress={() => void shareInvite(league.name, league.invite_code)} />
          {canGovern && (
            <Button small kind="plain" style={{ marginVertical: -8 }} title="Cambia codice" busy={regenerate.busy} onPress={() => confirm('Cambiare il codice?', 'Quello vecchio smette di funzionare. Chi è già dentro resta dentro.', 'Cambia codice', () => regenerate.run())} />
          )}
        </View>
      </Ticket>

      <Section title="Giocatori" right={<Text v="small" tone="dim">{count(people.length, 'iscritto', 'iscritti')}</Text>}>
        <Group>
          {people.map((m) => <Row key={m.id} testID={`member-${m.name}`} left={<Avatar member={m} size={38} />} title={m.id === me.id ? `${m.name} (tu)` : m.name} value={m.role === 'member' ? undefined : ROLE_LABEL[m.role]} onPress={() => open(m)} />)}
        </Group>
        {canGovern && <Text v="small" tone="dim">Tocca un nome per {isAdmin ? 'cambiare il ruolo o ' : ''}togliere qualcuno dalla lega.</Text>}
      </Section>

      <Section title="Ospiti">
        {guests.length > 0 && <Group>{guests.map((m) => <Row key={m.id} testID={`guest-${m.name}`} left={<Avatar member={m} size={38} />} title={m.name} subtitle="Senza account" onPress={() => open(m)} />)}</Group>}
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

      {isAdmin && <Rules key={league.id} />}

      <Group>
        <Row testID="go-seasons" icon="trophy" title="Stagioni" subtitle={season ? `In corso ${season.name}${seasons.length > 1 ? `, ${count(seasons.length - 1, 'archiviata', 'archiviate')}` : ''}` : undefined} onPress={() => router.push('/league/seasons')} />
        <Row testID="go-money" icon="wallet" title="Conti" subtitle="Chi deve ancora pagare la quota" onPress={() => router.push('/league/money')} />
        <Row testID="go-log" icon="history" title="Registro modifiche" subtitle="Correzioni, riaperture, permessi" onPress={() => router.push('/league/log')} />
        <Row testID="leave" icon="logout" danger chevron={false} title="Lascia la lega" onPress={() => confirm('Lasciare la lega?', 'Le partite che hai giocato restano nello storico. Puoi rientrare con il codice.', 'Lascia', () => leave.run())} />
      </Group>
      {isAdmin && <DeleteLeague />}
    </Screen>
  );
}

function Rules() {
  const { league } = useCurrentLeague();
  const toast = useToast();
  const [name, setName] = useState(league.name);
  const [min, setMin] = useState(league.ranking_min_matches);
  const [hours, setHours] = useState(league.voting_hours);
  const [early, setEarly] = useState(league.voting_min_hours);
  const [votes, setVotes] = useState<VoteVisibility>(league.vote_visibility ?? 'admins');
  const dirty = name.trim() !== league.name || min !== league.ranking_min_matches || hours !== league.voting_hours || early !== league.voting_min_hours || votes !== (league.vote_visibility ?? 'admins');
  const save = useAction(() => api.updateLeague(league.id, { name: name.trim(), ranking_min_matches: min, voting_hours: hours, voting_min_hours: Math.min(early, hours), vote_visibility: votes }), {
    leagueId: league.id, onSuccess: () => toast('Regole salvate'), onError: (e) => toast(e.message, 'error'),
  });
  const line = (title: string, body: string, control: React.ReactNode) => (
    <View key={title} style={{ paddingHorizontal: 18, paddingVertical: 12, gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Text v="strong" style={{ flex: 1 }}>{title}</Text>
        {control}
      </View>
      <Text v="small" tone="dim">{body}</Text>
    </View>
  );
  return (
    <Section title="Regole">
      <Field label="Nome della lega" testID="rename-league" value={name} onChangeText={setName} maxLength={40} />
      <Group>
        {line('Partite minime', 'Quante partite votate servono per entrare in classifica.', <Stepper label="Partite minime" value={min} min={1} max={30} onChange={setMin} />)}
        {line('Durata della votazione', 'Poi si pubblica da sola. Vale dalle prossime partite.', <Stepper label="Durata della votazione" value={hours} min={6} max={168} step={6} format={(v) => `${v} h`} onChange={setHours} />)}
        {line('Chiusura a mano', 'Prima di quanto tempo nessuno può chiudere la votazione.', <Stepper label="Attesa minima" value={early} min={0} max={hours} step={6} format={(v) => `${v} h`} onChange={setEarly} />)}
      </Group>
      <Labeled
        label="Voti delle pagelle"
        hint={`${votes === 'everyone' ? 'A pagelle uscite tutti vedono chi ha dato quale voto.' : 'I giocatori vedono solo le medie. Chi ha dato quale voto lo vedono solo gli admin.'} Vale dalle prossime partite, e chi vota lo legge prima di inviare.`}>
        <Segmented value={votes} onChange={setVotes} options={[{ value: 'admins', label: 'Anonimi' }, { value: 'everyone', label: 'Palesi' }]} />
      </Labeled>
      {dirty && <Button testID="save-rules" title="Salva le regole" busy={save.busy} disabled={name.trim().length < 2} onPress={() => save.run()} />}
    </Section>
  );
}

function DeleteLeague() {
  const { league } = useCurrentLeague();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const del = useAction(() => api.deleteLeague(league.id, name), { leagueId: league.id, onSuccess: () => { toast('Lega eliminata'); router.dismissTo('/'); }, onError: (e) => toast(e.message, 'error') });
  if (!open) return <Button testID="open-delete-league" kind="remove" title="Elimina la lega" onPress={() => setOpen(true)} />;
  return (
    <Section title="Elimina la lega">
      <Text tone="dim">Spariscono per tutti partite, voti, classifiche e premi. Non si torna indietro.</Text>
      <Field label={`Per confermare scrivi ${league.name}`} testID="delete-name" value={name} onChangeText={setName} autoCorrect={false} />
      <Button testID="delete-league" kind="danger" title="Elimina per sempre" busy={del.busy} disabled={name.trim().toLowerCase() !== league.name.toLowerCase()} onPress={() => del.run()} />
    </Section>
  );
}
