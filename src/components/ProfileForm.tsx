import { useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { api } from '@/data/actions';
import { keys } from '@/data/keys';
import { useAvatarUrls } from '@/data/queries';
import type { ActiveCard } from '@/domain/cards';
import type { Profile, Role, Stats } from '@/domain/types';
import { type AppError, toAppError } from '@/lib/errors';
import { deletePhotos, pickPhoto, uploadPhoto, type PickedPhoto } from '@/lib/photo';
import { Button } from '@/ui/Button';
import { Field, Labeled } from '@/ui/Field';
import { useToast } from '@/ui/feedback';
import { PlayerCard } from './card/PlayerCard';
import { RolePicker } from './RolePicker';

/** Modulo del profilo con la carta che cambia mentre scrivi. Usato in onboarding e nelle impostazioni. */
export function ProfileForm({ profile, stats, card, submitLabel, onSaved, header }: {
  profile: Profile; stats?: Stats; card?: ActiveCard; submitLabel: string; onSaved: () => void; header?: ReactNode;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const [fullName, setFullName] = useState(profile.full_name);
  const [nickname, setNickname] = useState(profile.nickname ?? '');
  const [number, setNumber] = useState(profile.jersey_number?.toString() ?? '');
  const [role, setRole] = useState<Role | null>(profile.primary_role);
  const [second, setSecond] = useState<Role | null>(profile.secondary_role);
  const [bio, setBio] = useState(profile.bio ?? '');
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [removed, setRemoved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const saved = useAvatarUrls([profile.avatar_path]);
  const currentUrl = !removed && profile.avatar_path ? saved?.[profile.avatar_path] : undefined;
  const shownUrl = photo?.uri ?? currentUrl;
  const jersey = number === '' ? null : Number(number);

  const pick = async (from: 'library' | 'camera') => {
    try {
      const p = await pickPhoto(from);
      if (p) setPhoto(p);
    } catch (e) {
      toast(toAppError(e).message, 'error');
    }
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const avatar_path = photo ? await uploadPhoto(profile.id, photo) : removed ? null : profile.avatar_path;
      await api.updateProfile(profile.id, {
        full_name: fullName.trim(), nickname: nickname.trim() || null, jersey_number: jersey,
        primary_role: role!, secondary_role: second, bio: bio.trim() || null, avatar_path,
      });
      if (avatar_path !== profile.avatar_path) await deletePhotos(profile.id, avatar_path).catch(() => {});
      await qc.invalidateQueries({ queryKey: keys.profile });
      void qc.invalidateQueries({ queryKey: ['league'] });
      onSaved();
    } catch (e) {
      setError((e as AppError).message);
    }
    setBusy(false);
  };

  return (
    <>
      {header}
      <View style={{ alignItems: 'center', gap: 16 }}>
        <PlayerCard
          width={Math.min(width * 0.58, 240)}
          stats={stats}
          card={card ?? { kind: 'lavagna', reason: 'Mai votato' }}
          player={{ name: nickname.trim() || fullName.trim() || 'Tu', role: role ?? 'JOL', number: jersey, avatarPath: photo ? null : profile.avatar_path, avatarUrl: shownUrl }}
        />
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
          <Button small kind="secondary" title={shownUrl ? 'Cambia foto' : 'Scegli una foto'} onPress={() => void pick('library')} />
          <Button small kind="secondary" title="Scatta" onPress={() => void pick('camera')} />
          {shownUrl && <Button small kind="plain" title="Togli" onPress={() => { setPhoto(null); setRemoved(true); }} />}
        </View>
      </View>
      <View style={{ gap: 20 }}>
        <Field label="Nome e cognome" testID="full-name" value={fullName} onChangeText={setFullName} maxLength={60} autoComplete="name" />
        <Field label="Soprannome sulla carta" testID="nickname" value={nickname} onChangeText={setNickname} maxLength={24} placeholder="Facoltativo" />
        <Field label="Numero di maglia" testID="number" value={number} onChangeText={(t) => setNumber(t.replace(/\D/g, '').slice(0, 2))} keyboardType="number-pad" placeholder="Da 0 a 99" />
        <Labeled label="Ruolo principale" hint={role ? undefined : 'Scegline uno per continuare: serve a fare squadre equilibrate.'}>
          <RolePicker value={role} onChange={(r) => { setRole(r); if (r === second) setSecond(null); }} />
        </Labeled>
        <Labeled label="Secondo ruolo, se ne hai uno">
          <RolePicker optional value={second} exclude={role} onChange={setSecond} />
        </Labeled>
        <Field label="Due parole su di te" value={bio} onChangeText={setBio} maxLength={160} multiline placeholder="Facoltativo. Per esempio: piede sinistro, fiato corto." error={error} />
      </View>
      <Button testID="save-profile" title={submitLabel} busy={busy} disabled={!role || !(nickname.trim() || fullName.trim())} onPress={() => void save()} />
    </>
  );
}
