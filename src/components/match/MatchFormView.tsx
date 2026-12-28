import { useEffect, useState, type ReactNode, type RefObject } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import type { MatchForm } from '@/data/actions';
import { rebase, sameFields } from '@/domain/form';
import { perSide, versus } from '@/domain/lineup';
import { rivalKey } from '@/domain/opponents';
import { fmtEuro, parseEuro } from '@/lib/money';
import { useNow } from '@/lib/now';
import { font, radius, useTheme } from '@/theme';
import { Button } from '@/ui/Button';
import { Chip, Stepper, ToggleRow } from '@/ui/controls';
import { DateField } from '@/ui/DateField';
import { Field, Labeled } from '@/ui/Field';
import { useToast } from '@/ui/feedback';
import { Group } from '@/ui/List';
import { useLeaveGuard } from '@/ui/useLeaveGuard';
import { DateOptionsEditor, firstOptions, validOptions } from './DateOptionsEditor';
import { Text } from '@/ui/Text';

const DURATIONS = [60, 90, 120];
/** Gli stessi limiti del database. */
const MINUTES = { min: 10, max: 300 };
const DAY = 86_400_000;
const feeText = (cents: number | null) => (cents ? fmtEuro(cents).replace(' €', '') : '');

/**
 * Modulo di una partita, uguale per crearla e per modificarla. Se i dati di partenza cambiano mentre lo si compila
 * (qualcun altro l'ha modificata) si aggiornano solo i campi non ancora toccati.
 */
export function MatchFormView({ initial, venues, rivals = [], submitLabel, busy, error, onSubmit, extra, played, poll, leaveRef }: {
  initial: MatchForm; venues: { venue: string; address: string }[]; submitLabel: string | ((past: boolean) => string); busy: boolean; error?: string; onSubmit: (f: MatchForm) => void;
  extra?: ReactNode | ((f: MatchForm) => ReactNode);
  /** Gli avversari gia' affrontati, da proporre. */
  rivals?: string[];
  /** Il risultato c'e' gia': si corregge il passato, non si programma. */
  played?: boolean;
  /** La data si puo' mettere ai voti: solo per una partita nuova. */
  poll?: boolean;
  /** Riceve la funzione con cui chi salva dice che si puo' uscire senza avvisi. */
  leaveRef?: RefObject<(() => void) | undefined>;
}) {
  const { c } = useTheme();
  const toast = useToast();
  const now = useNow();
  const [f, setF] = useState(initial);
  const [before, setBefore] = useState(initial);
  const [notes, setNotes] = useState(!!initial.notes);
  const [fee, setFee] = useState(feeText(initial.fee_cents));
  const cents = parseEuro(fee);
  const badTime = f.duration < MINUTES.min || f.duration > MINUTES.max;
  const side = perSide(f);
  // quante volte qualcun altro ha cambiato la partita sotto gli occhi di chi compila
  const [rebased, setRebased] = useState(0);
  if (!sameFields(before, initial)) {
    setBefore(initial);
    setF(rebase(f, before, initial));
    if (cents === before.fee_cents) setFee(feeText(initial.fee_cents));
    if (initial.notes) setNotes(true);
    // dopo il proprio salvataggio i dati nuovi sono quelli appena scritti: niente da dire
    const mine = { ...f, venue: f.venue.trim(), address: f.address.trim(), notes: f.notes.trim(), fee_cents: cents ?? null };
    if (!sameFields(mine, initial)) setRebased(rebased + 1);
  }
  useEffect(() => {
    if (rebased) toast('Qualcun altro ha modificato la partita: quello che hai scritto tu è rimasto.');
  }, [rebased, toast]);
  const polling = !!f.date_options;
  const past = !polling && new Date(f.starts_at).getTime() < now;
  // cio' che verrebbe salvato adesso, per sapere se uscendo si perderebbe qualcosa
  const dirty = !sameFields({ ...f, fee_cents: cents ?? before.fee_cents }, before) || cents === undefined;
  const allow = useLeaveGuard(dirty);
  useEffect(() => {
    if (leaveRef) leaveRef.current = allow;
  }, [leaveRef, allow]);
  const submit = () => {
    // lo stesso avversario scritto in un altro modo resta uno solo nel bilancio
    const opponent = rivals.find((r) => rivalKey(r) === rivalKey(f.opponent)) ?? f.opponent;
    onSubmit({ ...f, opponent: f.internal ? '' : opponent, fee_cents: cents ?? null, ...(f.date_options && { starts_at: f.date_options[0] }) });
  };
  const suggested = rivals.filter((r) => rivalKey(r) !== rivalKey(f.opponent)).filter((r) => !f.opponent.trim() || rivalKey(r).includes(rivalKey(f.opponent))).slice(0, 4);
  const set = (p: Partial<MatchForm>) => setF((v) => ({ ...v, ...p }));
  const known = venues.filter((v) => v.venue !== f.venue).slice(0, 3);
  return (
    <>
      <View style={{ gap: 22 }}>
        <Labeled label="Quando">
          {f.date_options ? (
            <DateOptionsEditor value={f.date_options} onChange={(date_options) => set({ date_options })} />
          ) : (
            <DateField
              value={new Date(f.starts_at)}
              onChange={(d) => set({ starts_at: d.toISOString() })}
              minimum={new Date(Math.min(now - 30 * DAY, new Date(before.starts_at).getTime()))}
              maximum={new Date(played ? now : now + 365 * DAY)}
            />
          )}
          {past && !played && <Text v="small" tone="warm" testID="past-date">È una data già passata: va bene solo se avete già giocato e vuoi registrare il risultato.</Text>}
          {poll && (
            <Button
              small kind="plain" testID="poll"
              title={polling ? 'Ho già la data' : 'Non so ancora quando: metti ai voti'}
              onPress={() => set({ date_options: polling ? null : firstOptions(new Date(Math.max(now + 3_600_000, new Date(f.starts_at).getTime())).toISOString()) })}
              style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }}
            />
          )}
        </Labeled>
        <Labeled label="Quanto dura">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1, justifyContent: 'center' }}>
              <TextInput
                testID="duration"
                accessibilityLabel="Durata in minuti"
                value={f.duration ? String(f.duration) : ''}
                onChangeText={(v) => set({ duration: Number(v.replace(/\D/g, '').slice(0, 3)) })}
                keyboardType="number-pad"
                selectTextOnFocus
                selectionColor={c.accentInk}
                style={[styles.minutes, { backgroundColor: c.surface, color: c.text, borderColor: badTime ? c.danger : 'transparent' }]}
              />
              <Text tone="dim" style={styles.unit}>minuti</Text>
            </View>
            {DURATIONS.map((d) => <Chip key={d} testID={`minutes-${d}`} label={String(d)} on={f.duration === d} onPress={() => set({ duration: d })} />)}
          </View>
          {badTime && <Text v="small" tone="danger" accessibilityLiveRegion="polite">Scrivi una durata fra {MINUTES.min} e {MINUTES.max} minuti.</Text>}
        </Labeled>
        <View style={{ gap: 10 }}>
          <Field label="Dove" testID="venue" value={f.venue} onChangeText={(venue) => set({ venue })} maxLength={60} placeholder="Nome del campo" />
          {known.length > 0 && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {known.map((v) => <Button key={v.venue} small kind="secondary" icon="pin" title={v.venue} onPress={() => set(v)} />)}
            </View>
          )}
        </View>
        <Field label="Indirizzo" testID="address" value={f.address} onChangeText={(address) => set({ address })} maxLength={160} placeholder="Facoltativo, apre le mappe" />
        <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 60, paddingVertical: 10, paddingLeft: 18, paddingRight: 10, borderRadius: radius.surface, backgroundColor: c.surface }}>
          <View style={{ flex: 1 }}>
            <Text v="strong">Si gioca {versus(side)}</Text>
            <Text v="small" tone="dim">{f.internal ? `Servono ${f.max_players} dei nostri` : 'Chi avanza fa i cambi'}</Text>
          </View>
          <Stepper testID="per-side" label="Giocatori per squadra" value={side} min={2} max={15} onChange={(n) => set({ max_players: n * 2 })} />
        </View>
        {!played && (
          <Group>
            <ToggleRow testID="internal" title="Giochiamo fra di noi" subtitle="Due squadre nostre, Chiari e Scuri" value={f.internal} onChange={(internal) => set({ internal })} />
          </Group>
        )}
        {!f.internal && (
          <View style={{ gap: 10 }}>
            <Field label="Contro chi" testID="opponent" value={f.opponent} onChangeText={(opponent) => set({ opponent })} maxLength={20} autoCorrect={false} placeholder="Facoltativo, per esempio Bar Sport" />
            {suggested.length > 0 && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {suggested.map((r) => <Chip key={r} testID={`rival-${r}`} label={r} on={false} onPress={() => set({ opponent: r })} />)}
              </View>
            )}
          </View>
        )}
        <Field label="Quota a testa in euro" testID="fee" value={fee} onChangeText={setFee} keyboardType="decimal-pad" maxLength={6} placeholder="Facoltativa, per esempio 6" error={cents === undefined ? 'Scrivi un importo, per esempio 6 oppure 6,50.' : undefined} />
        {typeof extra === 'function' ? extra(f) : extra}
        {notes ? (
          <Field label="Note" value={f.notes} onChangeText={(v) => set({ notes: v })} multiline maxLength={500} placeholder="Per esempio: portate le pettorine, si entra dal retro." />
        ) : (
          <Button small kind="plain" icon="plus" title="Aggiungi una nota" onPress={() => setNotes(true)} style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }} />
        )}
      </View>
      <View style={{ gap: 10 }}>
        {error && <Text v="small" tone="danger" accessibilityLiveRegion="polite">{error}</Text>}
        <Button testID="submit" title={polling ? 'Manda il sondaggio' : typeof submitLabel === 'string' ? submitLabel : submitLabel(past)} busy={busy} disabled={!f.venue.trim() || cents === undefined || badTime || (!!f.date_options && !validOptions(f.date_options, now))} onPress={submit} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  minutes: { minHeight: 52, borderRadius: radius.control, borderWidth: 1.5, paddingLeft: 15, paddingRight: 64, fontFamily: font.semibold, fontSize: 16 },
  unit: { position: 'absolute', right: 14, pointerEvents: 'none' },
});
