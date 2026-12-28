import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import type { MatchForm } from '@/data/actions';
import { rebase, sameFields } from '@/domain/form';
import { fmtEuro, parseEuro } from '@/lib/money';
import { useNow } from '@/lib/now';
import { radius, useTheme } from '@/theme';
import { Button } from '@/ui/Button';
import { Segmented, Stepper } from '@/ui/controls';
import { DateField } from '@/ui/DateField';
import { Field, Labeled } from '@/ui/Field';
import { useToast } from '@/ui/feedback';
import { Text } from '@/ui/Text';

const DURATIONS = [60, 90, 120];
const DAY = 86_400_000;
const feeText = (cents: number | null) => (cents ? fmtEuro(cents).replace(' €', '') : '');

/**
 * Modulo di una partita, uguale per crearla e per modificarla. Se i dati di partenza cambiano mentre lo si compila
 * (qualcun altro l'ha modificata) si aggiornano solo i campi non ancora toccati.
 */
export function MatchFormView({ initial, venues, submitLabel, busy, error, onSubmit, extra }: {
  initial: MatchForm; venues: { venue: string; address: string }[]; submitLabel: string | ((past: boolean) => string); busy: boolean; error?: string; onSubmit: (f: MatchForm) => void; extra?: ReactNode;
}) {
  const { c } = useTheme();
  const toast = useToast();
  const now = useNow();
  const [f, setF] = useState(initial);
  const [before, setBefore] = useState(initial);
  const [notes, setNotes] = useState(!!initial.notes);
  const [fee, setFee] = useState(feeText(initial.fee_cents));
  const cents = parseEuro(fee);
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
  const past = new Date(f.starts_at).getTime() < now;
  const set = (p: Partial<MatchForm>) => setF((v) => ({ ...v, ...p }));
  const known = venues.filter((v) => v.venue !== f.venue).slice(0, 3);
  return (
    <>
      <View style={{ gap: 22 }}>
        <Labeled label="Quando">
          <DateField
            value={new Date(f.starts_at)}
            onChange={(d) => set({ starts_at: d.toISOString() })}
            minimum={new Date(Math.min(now - 30 * DAY, new Date(before.starts_at).getTime()))}
            maximum={new Date(now + 365 * DAY)}
          />
          {past && <Text v="small" tone="warm" testID="past-date">È una data già passata: va bene solo se avete già giocato e vuoi registrare il risultato.</Text>}
        </Labeled>
        <Labeled label="Quanto dura">
          <Segmented options={[...new Set([...DURATIONS, before.duration])].sort((a, b) => a - b).map((d) => ({ value: String(d), label: DURATIONS.includes(before.duration) ? `${d} minuti` : `${d} min` }))} value={String(f.duration)} onChange={(v) => set({ duration: Number(v) })} />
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
        <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 60, paddingLeft: 18, paddingRight: 10, borderRadius: radius.surface, backgroundColor: c.surface }}>
          <View style={{ flex: 1 }}>
            <Text v="strong">Giocatori</Text>
            <Text v="small" tone="dim">{f.max_players % 2 ? `${Math.floor(f.max_players / 2)} contro ${Math.ceil(f.max_players / 2)}` : `${f.max_players / 2} contro ${f.max_players / 2}`}</Text>
          </View>
          <Stepper label="Giocatori" value={f.max_players} min={4} max={30} onChange={(max_players) => set({ max_players })} />
        </View>
        <Field label="Quota a testa in euro" testID="fee" value={fee} onChangeText={setFee} keyboardType="decimal-pad" maxLength={6} placeholder="Facoltativa, per esempio 6" error={cents === undefined ? 'Scrivi un importo, per esempio 6 oppure 6,50.' : undefined} />
        {extra}
        {notes ? (
          <Field label="Note" value={f.notes} onChangeText={(v) => set({ notes: v })} multiline maxLength={500} placeholder="Per esempio: portate le pettorine, si entra dal retro." />
        ) : (
          <Button small kind="plain" icon="plus" title="Aggiungi una nota" onPress={() => setNotes(true)} style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }} />
        )}
      </View>
      <View style={{ gap: 10 }}>
        {error && <Text v="small" tone="danger" accessibilityLiveRegion="polite">{error}</Text>}
        <Button testID="submit" title={typeof submitLabel === 'string' ? submitLabel : submitLabel(past)} busy={busy} disabled={!f.venue.trim() || cents === undefined} onPress={() => onSubmit({ ...f, fee_cents: cents ?? null })} />
      </View>
    </>
  );
}
