import Constants from 'expo-constants';
import { useState } from 'react';
import { AccountAccess } from '@/components/AccountAccess';
import { api } from '@/data/actions';
import { toAppError } from '@/lib/errors';
import { deletePhotos } from '@/lib/photo';
import { unregisterPush } from '@/lib/push';
import { useSession } from '@/state/session';
import { useTheme, type ThemeMode } from '@/theme';
import { Button } from '@/ui/Button';
import { Segmented } from '@/ui/controls';
import { confirm } from '@/ui/dialog';
import { Field } from '@/ui/Field';
import { useToast } from '@/ui/feedback';
import { Section } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

export default function Account() {
  const { mode, setMode } = useTheme();
  const { session, signOut } = useSession();
  const toast = useToast();
  const [deleting, setDeleting] = useState(false);
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    setBusy(true);
    try {
      // prima le foto, finche' c'e' ancora il permesso di cancellarle
      await deletePhotos(session!.user.id);
      await unregisterPush().catch(() => {});
      await api.deleteAccount();
      toast('Account eliminato');
      await signOut();
    } catch (e) {
      toast(toAppError(e).message, 'error');
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Section title="Aspetto">
        <Segmented<ThemeMode> value={mode} onChange={setMode} options={[{ value: 'dark', label: 'Notturna' }, { value: 'light', label: 'Di giorno' }, { value: 'system', label: 'Automatico' }]} />
      </Section>
      <Section title="Account">
        <Text tone="dim">Sei dentro come {session?.user.email ?? 'utente'}.</Text>
        <AccountAccess />
        <Button testID="sign-out" kind="secondary" icon="logout" title="Esci" onPress={() => confirm('Uscire dall\'account?', 'I tuoi dati restano al sicuro: li ritrovi al prossimo accesso.', 'Esci', () => void signOut(), false)} />
      </Section>
      <Section title="I tuoi dati">
        <Text tone="dim">Nome, foto e statistiche li vedono solo i giocatori delle tue leghe. Chi può vedere i voti che dai lo decide ogni lega: è scritto accanto al pulsante, prima di inviarli. Le medie escono solo se avete votato almeno in tre.</Text>
        <Text tone="dim">Eliminando l&apos;account spariscono profilo, foto, notifiche e accesso. Le partite che hai giocato restano nello storico degli altri con il nome «Ex giocatore».</Text>
        {deleting ? (
          <>
            <Field label="Per confermare scrivi ELIMINA" testID="delete-word" value={word} onChangeText={setWord} autoCapitalize="characters" autoCorrect={false} />
            <Button testID="delete-account" kind="danger" title="Elimina l'account per sempre" busy={busy} disabled={word.trim().toUpperCase() !== 'ELIMINA'} onPress={() => void remove()} />
          </>
        ) : (
          <Button testID="open-delete" kind="remove" title="Elimina l'account" onPress={() => setDeleting(true)} />
        )}
      </Section>
      <Text v="small" tone="faint" center>Ognissanti FC {Constants.expoConfig?.version}</Text>
    </Screen>
  );
}
