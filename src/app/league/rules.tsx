import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { api, useAction } from '@/data/actions';
import type { VoteVisibility } from '@/domain/types';
import { useCurrentLeague } from '@/state/session';
import { Button } from '@/ui/Button';
import { Chips, Segmented, Stepper, ToggleRow } from '@/ui/controls';
import { Field, Labeled } from '@/ui/Field';
import { Empty, useToast } from '@/ui/feedback';
import { Group, Section } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { useLeaveGuard } from '@/ui/useLeaveGuard';

export default function RulesScreen() {
  const { league, isAdmin } = useCurrentLeague();
  // cambiando lega il modulo riparte dai suoi valori
  return (
    <Screen>
      {isAdmin ? (
        <>
          <Rules key={league.id} />
          <DeleteLeague />
        </>
      ) : <Empty icon="lock" title="Solo per gli admin" body="Le regole della lega le cambia chi la amministra." />}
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
  const [pay, setPay] = useState(league.pay_link ?? '');
  const [app, setApp] = useState(league.app_link ?? '');
  const [pig, setPig] = useState(league.porcobaleno !== false);
  const [reveal, setReveal] = useState(league.reveal_hour ?? null);
  const [more, setMore] = useState(false);
  const payLink = asLink(pay);
  const appLink = asLink(app);
  const dirty = name.trim() !== league.name || min !== league.ranking_min_matches || hours !== league.voting_hours || early !== league.voting_min_hours || votes !== (league.vote_visibility ?? 'admins')
    || payLink !== (league.pay_link ?? null) || appLink !== (league.app_link ?? null) || pig !== (league.porcobaleno !== false) || reveal !== (league.reveal_hour ?? null);
  useLeaveGuard(dirty);
  const save = useAction(() => api.updateLeague(league.id, { name: name.trim(), ranking_min_matches: min, voting_hours: hours, voting_min_hours: Math.min(early, hours), vote_visibility: votes, pay_link: payLink, app_link: appLink, porcobaleno: pig, reveal_hour: reveal }), {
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
    <View style={{ gap: 20 }}>
      <Field label="Nome della lega" testID="rename-league" value={name} onChangeText={setName} maxLength={40} />
      <Labeled
        label="Quando escono le pagelle"
        hint={reveal === null ? 'Appena hanno finito tutti, o allo scadere del tempo.' : `Tutti insieme alle ${reveal}:00, così i voti si scoprono nello stesso momento. Vale dalle prossime partite.`}>
        <Chips value={String(reveal)} onChange={(v) => setReveal(v === 'null' ? null : Number(v))} options={[{ value: 'null', label: 'Subito' }, ...[...new Set([20, 21, 22, ...(reveal === null ? [] : [reveal])])].sort((a, b) => a - b).map((h) => ({ value: String(h), label: `Alle ${h}` }))]} />
      </Labeled>
      <Labeled
        label="Voti delle pagelle"
        hint={`${votes === 'everyone' ? 'A pagelle uscite tutti vedono chi ha dato quale voto.' : 'I giocatori vedono solo le medie. Chi ha dato quale voto lo vedono solo gli admin.'} Vale dalle prossime partite, e chi vota lo legge prima di inviare.`}>
        <Segmented value={votes} onChange={setVotes} options={[{ value: 'admins', label: 'Riservati' }, { value: 'everyone', label: 'Palesi' }]} />
      </Labeled>
      <Group>
        <ToggleRow testID="porcobaleno" title="Porcobaleno" subtitle="Bandierina arcobaleno a chi prende il voto più basso. Accendetela se diverte tutti." value={pig} onChange={setPig} />
      </Group>
      <Field label="Link per pagare la quota" testID="pay-link" value={pay} onChangeText={setPay} autoCapitalize="none" autoCorrect={false} keyboardType="url" maxLength={200} placeholder="https://paypal.me/nome" error={payLink === undefined ? LINK_ERROR : undefined} hint="PayPal, Satispay o altro. Compare a chi deve pagare e nel promemoria." />
      <Field label="Link per scaricare l'app" testID="app-link" value={app} onChangeText={setApp} autoCapitalize="none" autoCorrect={false} keyboardType="url" maxLength={200} placeholder="https://testflight.apple.com/join/…" error={appLink === undefined ? LINK_ERROR : undefined} hint="Finisce nel messaggio d'invito, per chi non l'ha ancora." />
      {!more ? (
        <Button testID="more-rules" small kind="plain" title="Altre regole" onPress={() => setMore(true)} />
      ) : (
        <Group>
          {line('Partite minime', 'Quante partite votate servono per entrare in classifica.', <Stepper label="Partite minime" value={min} min={1} max={30} onChange={setMin} />)}
          {line('Durata della votazione', 'Poi si pubblica da sola. Vale dalle prossime partite.', <Stepper label="Durata della votazione" value={hours} min={6} max={168} step={6} format={(v) => `${v} h`} onChange={setHours} />)}
          {line('Chiusura a mano', 'Prima di quanto tempo nessuno può chiudere la votazione.', <Stepper label="Attesa minima" value={early} min={0} max={hours} step={6} format={(v) => `${v} h`} onChange={setEarly} />)}
        </Group>
      )}
      {dirty && <Button testID="save-rules" title="Salva le regole" busy={save.busy} disabled={name.trim().length < 2 || payLink === undefined || appLink === undefined} onPress={() => save.run()} />}
    </View>
  );
}

const LINK_ERROR = 'Serve un indirizzo completo, che cominci con https://';
/** null se vuoto, undefined se non e' un indirizzo che si possa aprire. */
function asLink(text: string): string | null | undefined {
  const v = text.trim();
  if (!v) return null;
  return /^https:\/\/[^\s]+\.[^\s]+$/.test(v) && v.length <= 200 ? v : undefined;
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
