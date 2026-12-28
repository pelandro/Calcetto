import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { RolePicker } from '@/components/RolePicker';
import { api, useAction } from '@/data/actions';
import type { Member, MemberRole, Role } from '@/domain/types';
import { shareInvite } from '@/state/invite';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { Button } from '@/ui/Button';
import { Segmented } from '@/ui/controls';
import { confirm } from '@/ui/dialog';
import { Field, Labeled } from '@/ui/Field';
import { useToast } from '@/ui/feedback';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

/** Senza id: nuovo ospite. Con id: permessi di un iscritto o scheda di un ospite. */
export default function MemberSheet() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { member } = useLeagueData();
  const m = member(id);
  if (id && !m) return <Sheet title="Giocatore non trovato">{null}</Sheet>;
  return !m || m.is_guest ? <Guest m={m} /> : <Permissions m={m} />;
}

function useMemberAction<A extends unknown[], R>(fn: (...a: A) => Promise<R>, message: string) {
  const toast = useToast();
  const { league } = useCurrentLeague();
  return useAction(fn, { leagueId: league.id, onSuccess: () => { toast(message); router.back(); }, onError: (e) => toast(e.message, 'error') });
}

function Guest({ m }: { m: Member | undefined }) {
  const { league, isAdmin } = useCurrentLeague();
  const toast = useToast();
  const [name, setName] = useState(m?.name ?? '');
  const [role, setRole] = useState<Role | null>(m?.primary_role ?? 'JOL');
  const save = useMemberAction(() => api.saveGuest(league.id, m?.id ?? null, name, role!), m ? 'Ospite aggiornato' : 'Ospite aggiunto');
  const claim = useAction(() => api.guestClaim(m!.id), { onSuccess: (code) => void shareInvite(league.name, code, m!.name), onError: (e) => toast(e.message, 'error') });
  if (m && m.status !== 'active') return <Restore m={m} />;
  return (
    <Sheet title={m ? m.name : 'Nuovo ospite'}>
      {!m && <Text tone="dim">Per chi gioca con voi ma non ha l&apos;app. Riceve voti e statistiche; se un giorno si iscrive, si riprende tutto lo storico.</Text>}
      <Field label="Nome" testID="guest-name" value={name} onChangeText={setName} maxLength={24} autoFocus={!m} />
      <Labeled label="Ruolo"><RolePicker value={role} onChange={setRole} /></Labeled>
      <Button testID="save-guest" title={m ? 'Salva' : 'Aggiungi'} busy={save.busy} disabled={!name.trim() || !role} onPress={() => save.run()} />
      {m && isAdmin && (
        <View style={{ gap: 6 }}>
          <Button testID="claim" kind="secondary" icon="share" title={`Manda il profilo a ${m.name}`} busy={claim.busy} onPress={() => claim.run()} />
          <Text v="small" tone="dim">Un codice solo suo: iscrivendosi diventa titolare di questo profilo, con le partite già giocate.</Text>
        </View>
      )}
      {m && isAdmin && <Remove m={m} />}
    </Sheet>
  );
}

function Permissions({ m }: { m: Member }) {
  const role = useMemberAction((r: MemberRole) => api.setMemberRole(m.id, r), 'Permessi aggiornati');
  if (m.status !== 'active') return <Restore m={m} />;
  const explain: Record<MemberRole, string> = {
    member: 'Risponde alle convocazioni e vota.',
    organizer: 'In più crea partite, fa le squadre e registra i risultati.',
    admin: 'Può fare tutto: giocatori, permessi, stagioni, votazioni.',
  };
  return (
    <Sheet title={m.name}>
      <Labeled label="Cosa può fare" hint={explain[m.role]}>
        <Segmented value={m.role} onChange={role.run} options={[{ value: 'member', label: 'Gioca' }, { value: 'organizer', label: 'Organizza' }, { value: 'admin', label: 'Amministra' }]} />
      </Labeled>
      <Button kind="secondary" title="Vedi il profilo" onPress={() => { router.back(); router.push(`/player/${m.id}`); }} />
      <Remove m={m} />
    </Sheet>
  );
}

function Remove({ m }: { m: Member }) {
  const remove = useMemberAction(() => api.setMemberActive(m.id, false), 'Giocatore rimosso');
  return (
    <Button
      testID="remove-member"
      kind="remove"
      title="Rimuovi dalla lega"
      busy={remove.busy}
      onPress={() => confirm(`Rimuovere ${m.name}?`, 'Le partite che ha giocato restano nello storico. Puoi riammetterlo quando vuoi.', 'Rimuovi', () => remove.run())}
    />
  );
}

function Restore({ m }: { m: Member }) {
  const restore = useMemberAction(() => api.setMemberActive(m.id, true), 'Riammesso nella lega');
  return (
    <Sheet title={m.name}>
      <Text tone="dim">Non fa più parte della lega. Riammettendolo ritrova le sue statistiche.</Text>
      <Button testID="restore-member" title="Riammetti" busy={restore.busy} onPress={() => restore.run()} />
    </Sheet>
  );
}
