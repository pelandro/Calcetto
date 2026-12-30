import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { RolePicker } from '@/components/RolePicker';
import { ShirtField, useShirtHolder } from '@/components/ShirtField';
import { api, useAction } from '@/data/actions';
import { canEditMember, MEMBER_ROLES, ROLE_LABEL } from '@/domain/permissions';
import { parseShirt } from '@/domain/person';
import type { Member, MemberRole, Role } from '@/domain/types';
import { shareInvite } from '@/state/invite';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { useTheme } from '@/theme';
import { Button } from '@/ui/Button';
import { confirm } from '@/ui/dialog';
import { Field, Labeled } from '@/ui/Field';
import { useToast } from '@/ui/feedback';
import { Icon } from '@/ui/icons';
import { Group, Row } from '@/ui/List';
import { Avatar } from '@/ui/Avatar';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

/** Senza id: nuovo ospite. Con id: permessi di un iscritto o scheda di un ospite. */
export default function MemberSheet() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { member } = useLeagueData();
  const { me } = useCurrentLeague();
  const m = member(id);
  if (id && !m) return <Sheet title="Giocatore non trovato">{null}</Sheet>;
  if (m && !canEditMember(me.role, m)) return <Sheet title={m.name}><Text tone="dim">{ROLE_LABEL[m.role]}. Solo un admin può cambiare questo ruolo.</Text></Sheet>;
  return !m || m.is_guest ? <Guest m={m} /> : <Permissions m={m} />;
}

function useMemberAction<A extends unknown[], R>(fn: (...a: A) => Promise<R>, message: string) {
  const toast = useToast();
  const { league } = useCurrentLeague();
  return useAction(fn, { leagueId: league.id, onSuccess: () => { toast(message); router.back(); }, onError: (e) => toast(e.message, 'error') });
}

function Guest({ m }: { m: Member | undefined }) {
  const { league, canGovern } = useCurrentLeague();
  const toast = useToast();
  const [name, setName] = useState(m?.name ?? '');
  const [role, setRole] = useState<Role | null>(m?.primary_role ?? 'JOL');
  const savedShirt = m?.shirt_number?.toString() ?? '';
  const [typedShirt, setShirt] = useState<string | null>(null);
  const shirt = typedShirt ?? savedShirt;
  const holder = useShirtHolder(shirt, m?.id);
  const save = useAction(async () => {
    const guest = (await api.saveGuest(league.id, m?.id ?? null, name, role!)) as string;
    // l'ospite a questo punto c'e': se il numero viene rifiutato si chiude lo stesso, o riprovando se ne creerebbe un doppione
    if (shirt === savedShirt) return null;
    return api.setShirtNumber(guest, parseShirt(shirt)).then(() => null, (e: Error) => e.message);
  }, {
    leagueId: league.id,
    onSuccess: (refused) => {
      const done = m ? 'Ospite aggiornato' : 'Ospite aggiunto';
      toast(refused ? `${done}, ma senza il numero. ${refused}` : done, refused ? 'error' : undefined);
      router.back();
    },
    onError: (e) => toast(e.message, 'error'),
  });
  const claim = useAction(() => api.guestClaim(m!.id), { onSuccess: (code) => void shareInvite(league, code, m!.name), onError: (e) => toast(e.message, 'error') });
  if (m && m.status !== 'active') return <Restore m={m} />;
  const fresh = !!m && neverPlayed(m);
  return (
    <Sheet title={m ? m.name : 'Nuovo ospite'}>
      {!m && <Text tone="dim">Per chi gioca con voi ma non ha l&apos;app. Riceve voti e statistiche; se un giorno si iscrive, si riprende tutto lo storico.</Text>}
      <Field label="Nome" testID="guest-name" value={name} onChangeText={setName} maxLength={24} autoFocus={!m} />
      <Labeled label="Ruolo"><RolePicker value={role} onChange={setRole} /></Labeled>
      <ShirtField value={shirt} onChange={setShirt} holder={holder} />
      <Button testID="save-guest" title={m ? 'Salva' : 'Aggiungi'} busy={save.busy} disabled={!name.trim() || !role || !!holder} onPress={() => save.run()} />
      {m && canGovern && (
        <View style={{ gap: 6 }}>
          <Button testID="claim" kind="secondary" icon="share" title={`Manda il profilo a ${m.name}`} busy={claim.busy} onPress={() => claim.run()} />
          <Text v="small" tone="dim">Un codice solo suo: iscrivendosi diventa titolare di questo profilo, con le partite già giocate.</Text>
        </View>
      )}
      {m && canGovern && <AlreadyMember guest={m} />}
      {fresh ? <DeleteGuest m={m} /> : m && canGovern && <Remove m={m} />}
    </Sheet>
  );
}

/** L'ospite si e' iscritto da solo, senza il suo codice: le due persone diventano una. */
function AlreadyMember({ guest }: { guest: Member }) {
  const { active } = useLeagueData();
  const [open, setOpen] = useState(false);
  const merge = useMemberAction((id: string) => api.mergeGuest(guest.id, id), 'Partite unite');
  const people = active.filter((p) => !p.is_guest);
  if (!open) return <Button testID="open-merge" kind="plain" title="Si è già iscritto?" onPress={() => setOpen(true)} />;
  return (
    <View style={{ gap: 8 }}>
      <Text v="strong">Chi è {guest.name}?</Text>
      <Text v="small" tone="dim">Le partite, i gol e i voti dell&apos;ospite passano all&apos;iscritto che scegli e l&apos;ospite sparisce.</Text>
      <Group>
        {people.map((p) => (
          <Row
            key={p.id}
            testID={`merge-${p.name}`}
            left={<Avatar member={p} size={34} />}
            title={p.name}
            chevron={false}
            onPress={merge.busy ? undefined : () => confirm(`${guest.name} e ${p.name} sono la stessa persona?`, `Tutto quello che ha fatto ${guest.name} passa a ${p.name}. Non si torna indietro.`, 'Unisci', () => merge.run(p.id))}
          />
        ))}
      </Group>
    </View>
  );
}

function Permissions({ m }: { m: Member }) {
  const { c } = useTheme();
  const { isAdmin } = useCurrentLeague();
  const role = useMemberAction((r: MemberRole) => api.setMemberRole(m.id, r), 'Ruolo aggiornato');
  // un admin puo' togliere il ruolo anche a chi glielo ha dato: non deve bastare un tocco sbagliato
  const choose = (r: MemberRole) =>
    r === 'admin'
      ? confirm(`${m.name} admin?`, 'Potrà fare tutto: vedere i voti, cambiare i ruoli di tutti, anche il tuo, ed eliminare la lega.', 'Conferma', () => role.run(r), false)
      : role.run(r);
  if (m.status !== 'active') return <Restore m={m} />;
  return (
    <Sheet title={m.name}>
      <Shirt m={m} />
      {isAdmin ? (
        <Labeled label="Ruolo nella lega">
          <Group style={{ backgroundColor: c.raised }}>
            {MEMBER_ROLES.map((r) => (
              <Row
                key={r.role}
                testID={`role-${r.role}`}
                title={r.label}
                subtitle={r.can}
                subtitleLines={4}
                selected={r.role === m.role}
                chevron={false}
                right={r.role === m.role ? <Icon name="check" color={c.accentInk} /> : undefined}
                onPress={() => { if (r.role !== m.role && !role.busy) choose(r.role); }}
              />
            ))}
          </Group>
        </Labeled>
      ) : (
        <Text tone="dim">{ROLE_LABEL[m.role]}. I ruoli li decidono gli admin.</Text>
      )}
      <Remove m={m} />
    </Sheet>
  );
}

/** Il numero di un compagno: lui lo cambia dal suo profilo, admin e vice anche da qui. */
function Shirt({ m }: { m: Member }) {
  const saved = m.shirt_number?.toString() ?? '';
  // finche' non lo si tocca vale quello salvato: se lo cambia l'interessato a scheda aperta, si vede il nuovo
  const [typed, setShirt] = useState<string | null>(null);
  const shirt = typed ?? saved;
  const holder = useShirtHolder(shirt, m.id);
  const save = useMemberAction(() => api.setShirtNumber(m.id, parseShirt(shirt)), 'Numero salvato');
  return (
    <View style={{ gap: 8 }}>
      <ShirtField value={shirt} onChange={setShirt} holder={holder} />
      {shirt !== saved && <Button testID="save-shirt" kind="secondary" title="Salva il numero" busy={save.busy} disabled={!!holder} onPress={() => save.run()} />}
    </View>
  );
}

/** Se il telefono ha ancora dati di una versione vecchia non lo sa: allora si propone solo la rimozione, che si puo' disfare. */
const neverPlayed = (m: Member) => m.is_guest && m.has_played === false;

/** Chi non ha mai giocato non lascia niente nello storico: si elimina invece di finire fra i rimossi. */
function DeleteGuest({ m }: { m: Member }) {
  const del = useMemberAction(() => api.deleteGuest(m.id), 'Ospite eliminato');
  return (
    <Button
      testID="delete-guest"
      kind="remove"
      title="Elimina l'ospite"
      busy={del.busy}
      onPress={() => confirm(`Eliminare ${m.name}?`, 'Non ha mai giocato: sparisce del tutto, anche dalle convocazioni. Non si torna indietro.', 'Elimina', () => del.run())}
    />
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
      <Text tone="dim">Non fa più parte della lega. {neverPlayed(m) ? 'Non ha mai giocato: puoi anche eliminarlo del tutto.' : 'Riammettendolo ritrova le sue statistiche.'}</Text>
      <Button testID="restore-member" title="Riammetti" busy={restore.busy} onPress={() => restore.run()} />
      {neverPlayed(m) && <DeleteGuest m={m} />}
    </Sheet>
  );
}
