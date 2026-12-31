import { useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { api } from '@/data/actions';
import { keys } from '@/data/keys';
import { useAvatarUrls } from '@/data/queries';
import { CARD_STYLE, type ActiveCard } from '@/domain/cards';
import { ageOn, birthText, FOOT_LABEL, parseBirth, parseShirt, tagOf, typeBirth } from '@/domain/person';
import type { CardStyle, Foot, Member, Profile, Role, Stats } from '@/domain/types';
import { type AppError, toAppError } from '@/lib/errors';
import { deletePhotos, pickPhoto, uploadPhoto, type PickedPhoto } from '@/lib/photo';
import { useLeaveGuard } from '@/ui/useLeaveGuard';
import { Button } from '@/ui/Button';
import { Chip, Segmented } from '@/ui/controls';
import { Field, Labeled } from '@/ui/Field';
import { useToast } from '@/ui/feedback';
import { Text } from '@/ui/Text';
import { PlayerCard } from './card/PlayerCard';
import { RolePicker } from './RolePicker';
import { ShirtField, useShirtHolder } from './ShirtField';

/** Modulo del profilo con la carta che cambia mentre scrivi. Usato in onboarding e nelle impostazioni. */
export function ProfileForm({ profile, stats, card, member, submitLabel, onSaved, header }: {
  profile: Profile; stats?: Stats; card?: ActiveCard; submitLabel: string; onSaved: () => void; header?: ReactNode;
  /** Chi sono nella squadra: il numero di maglia si sceglie li'. Manca finche' non si e' in una squadra. */
  member?: Member;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const [fullName, setFullName] = useState(profile.full_name);
  const [nickname, setNickname] = useState(profile.nickname ?? '');
  const [role, setRole] = useState<Role | null>(profile.primary_role);
  const [second, setSecond] = useState<Role | null>(profile.secondary_role);
  const [bio, setBio] = useState(profile.bio ?? '');
  const [birth, setBirth] = useState(birthText(profile.birth_date));
  const [tag, setTag] = useState(profile.tag ?? '');
  const [foot, setFoot] = useState<Foot | null>(profile.foot);
  const [leftBirth, setLeftBirth] = useState(false);
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [style, setStyle] = useState<CardStyle>(profile.card_style ?? 'classic');
  const [removed, setRemoved] = useState(false);
  // la prima volta si chiede il minimo: il resto si apre a richiesta, o si fa dopo dal profilo
  const [more, setMore] = useState(!!profile.onboarded_at);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // finche' non lo si tocca vale quello salvato, anche se arriva dopo
  const [typedShirt, setShirt] = useState<string | null>(null);
  const savedShirt = member?.shirt_number?.toString() ?? '';
  const shirt = typedShirt ?? savedShirt;
  const holder = useShirtHolder(shirt, member?.id);

  const saved = useAvatarUrls([profile.avatar_path]);
  const currentUrl = !removed && profile.avatar_path ? saved?.[profile.avatar_path] : undefined;
  const shownUrl = photo?.uri ?? currentUrl;
  const name = nickname.trim() || fullName.trim();
  const birthDate = parseBirth(birth);
  const ready = !!role && !!name && birthDate !== undefined && tag.length !== 1 && !holder;
  const dirty = !!photo || removed || fullName !== profile.full_name || nickname !== (profile.nickname ?? '') || role !== profile.primary_role
    || second !== profile.secondary_role || bio !== (profile.bio ?? '') || birth !== birthText(profile.birth_date) || tag !== (profile.tag ?? '')
    || foot !== profile.foot || style !== (profile.card_style ?? 'classic') || shirt !== savedShirt;
  // in iscrizione non c'e' niente da perdere: il profilo va salvato comunque
  const leave = useLeaveGuard(dirty && !!profile.onboarded_at);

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
      // per primo: e' l'unico che il server puo' rifiutare perche' l'ha preso un altro
      if (member && shirt !== savedShirt) await api.setShirtNumber(member.id, parseShirt(shirt));
      const avatar_path = photo ? await uploadPhoto(profile.id, photo) : removed ? null : profile.avatar_path;
      await api.updateProfile(profile.id, {
        full_name: fullName.trim(), nickname: nickname.trim() || null, avatar_path,
        primary_role: role!, secondary_role: second, bio: bio.trim() || null,
        birth_date: birthDate ?? null, tag: tag || null, foot, card_style: style,
      });
      if (avatar_path !== profile.avatar_path) await deletePhotos(profile.id, avatar_path).catch(() => {});
      leave();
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
          card={card ?? { kind: 'prova', reason: 'Mai votato' }}
          player={{ name: name || 'Tu', role: role ?? 'JOL', tag: tag || null, age: ageOn(birthDate), foot, avatarUrl: shownUrl, style, number: parseShirt(shirt) }}
        />
        {card && <View style={{ width: 260 }}><Segmented value={style} onChange={setStyle} options={(Object.keys(CARD_STYLE) as CardStyle[]).map((s) => ({ value: s, label: CARD_STYLE[s], testID: `style-${s}` }))} /></View>}
        {more && (
          <>
            <Text v="small" tone="dim" center>L&apos;immagine la scegli tu: una foto, uno stemma, quello che vuoi. Puoi anche lasciarla vuota.</Text>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
              <Button testID="pick-image" small kind="secondary" title={shownUrl ? 'Cambia immagine' : 'Scegli un\'immagine'} onPress={() => void pick('library')} />
              <Button small kind="secondary" title="Scatta" onPress={() => void pick('camera')} />
              {shownUrl && <Button small kind="plain" title="Togli" onPress={() => { setPhoto(null); setRemoved(true); }} />}
            </View>
          </>
        )}
      </View>
      <View style={{ gap: 20 }}>
        <Field label="Nome e cognome" testID="full-name" value={fullName} onChangeText={setFullName} maxLength={60} autoComplete="name" />
        <Field label="Soprannome sulla carta" testID="nickname" value={nickname} onChangeText={setNickname} maxLength={24} placeholder="Facoltativo" />
        <Labeled label="Ruolo principale" hint={role ? undefined : 'Scegline uno per continuare: serve a fare squadre equilibrate.'}>
          <RolePicker value={role} onChange={(r) => { setRole(r); if (r === second) setSecond(null); }} />
        </Labeled>
        {!more ? (
          <>
            <Button testID="more-details" small kind="plain" title="Altri dettagli (facoltativi)" onPress={() => setMore(true)} />
            {!!error && <Text tone="danger">{error}</Text>}
          </>
        ) : (
          <>
            <Labeled label="Secondo ruolo, se ne hai uno">
              <RolePicker optional value={second} exclude={role} onChange={setSecond} />
            </Labeled>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1.35 }}><Field label="Data di nascita" testID="birth" value={birth} onChangeText={(t) => setBirth(typeBirth(t))} onBlur={() => setLeftBirth(!!birth)} keyboardType="number-pad" placeholder="gg/mm/aaaa" maxLength={10} error={birthDate === undefined && (birth.length === 10 || leftBirth) ? 'Data non valida' : undefined} /></View>
              <View style={{ flex: 1 }}><Field label="Sigla" testID="tag" value={tag} onChangeText={(t) => setTag(t.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4))} autoCapitalize="characters" autoCorrect={false} placeholder={name ? tagOf(name) : '2-4 lettere'} error={tag.length === 1 ? 'Almeno 2 lettere' : undefined} /></View>
            </View>
            {member && <ShirtField value={shirt} onChange={setShirt} holder={holder} />}
            <Labeled label="Piede" hint={foot ? 'Ritoccalo per toglierlo.' : undefined}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {(Object.keys(FOOT_LABEL) as Foot[]).map((f) => <Chip key={f} testID={`foot-${f}`} label={FOOT_LABEL[f]} on={foot === f} onPress={() => setFoot(foot === f ? null : f)} />)}
              </View>
            </Labeled>
            <Field label="Due parole su di te" value={bio} onChangeText={setBio} maxLength={160} multiline placeholder="Facoltativo. Per esempio: fiato corto, tiro forte." error={error} />
          </>
        )}
      </View>
      <Button testID="save-profile" title={submitLabel} busy={busy} disabled={!ready} onPress={() => void save()} />
    </>
  );
}
