import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import type { MatchForm } from '@/data/actions';
import { fmtEuro, parseEuro } from '@/lib/money';
import { radius, useTheme } from '@/theme';
import { Button } from '@/ui/Button';
import { Segmented, Stepper } from '@/ui/controls';
import { DateField } from '@/ui/DateField';
import { Field, Labeled } from '@/ui/Field';
import { Text } from '@/ui/Text';

const DURATIONS = ['60', '90', '120'] as const;

/** Modulo di una partita, uguale per crearla e per modificarla. */
export function MatchFormView({ initial, venues, submitLabel, busy, error, onSubmit, extra }: {
  initial: MatchForm; venues: { venue: string; address: string }[]; submitLabel: string; busy: boolean; error?: string; onSubmit: (f: MatchForm) => void; extra?: ReactNode;
}) {
  const { c } = useTheme();
  const [f, setF] = useState(initial);
  const [notes, setNotes] = useState(!!initial.notes);
  const [fee, setFee] = useState(initial.fee_cents ? fmtEuro(initial.fee_cents).replace(' €', '') : '');
  const cents = parseEuro(fee);
  const set = (p: Partial<MatchForm>) => setF((v) => ({ ...v, ...p }));
  const known = venues.filter((v) => v.venue !== f.venue).slice(0, 3);
  return (
    <>
      <View style={{ gap: 22 }}>
        <Labeled label="Quando">
          <DateField value={new Date(f.starts_at)} onChange={(d) => set({ starts_at: d.toISOString() })} />
        </Labeled>
        <Labeled label="Quanto dura">
          <Segmented options={DURATIONS.map((d) => ({ value: d as string, label: `${d} minuti` }))} value={String(f.duration)} onChange={(v) => set({ duration: Number(v) })} />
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
        <Button testID="submit" title={submitLabel} busy={busy} disabled={!f.venue.trim() || cents === undefined} onPress={() => onSubmit({ ...f, fee_cents: cents ?? null })} />
      </View>
    </>
  );
}
