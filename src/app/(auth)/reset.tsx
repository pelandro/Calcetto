import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { toAppError, unwrap } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { useToast } from '@/ui/feedback';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

export default function Reset() {
  const params = useLocalSearchParams<{ email?: string }>();
  const toast = useToast();
  const [email, setEmail] = useState(params.email ?? '');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(toAppError(e).message);
    }
    setBusy(false);
  };

  const send = () =>
    run(async () => {
      await unwrap(supabase.auth.resetPasswordForEmail(email.trim()));
      setSent(true);
    });
  const save = () =>
    run(async () => {
      await unwrap(supabase.auth.verifyOtp({ email: email.trim(), token: code, type: 'recovery' }));
      // da qui l'utente e' gia' dentro e questa schermata si chiude: l'esito va detto con un avviso
      try {
        await unwrap(supabase.auth.updateUser({ password }));
        toast('Password cambiata');
      } catch (e) {
        toast(`Sei dentro, ma la password è rimasta quella di prima. ${toAppError(e).message}`, 'error');
      }
    });

  if (!sent) {
    return (
      <Screen contentStyle={{ gap: 18 }}>
        <Text tone="dim">Scrivi l&apos;email del tuo account: ti mandiamo un codice per scegliere una nuova password.</Text>
        <Field label="Email" testID="email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" error={error} />
        <Button testID="submit" title="Manda il codice" busy={busy} disabled={!email.includes('@')} onPress={() => void send()} />
      </Screen>
    );
  }
  return (
    <Screen contentStyle={{ gap: 18 }}>
      <Text tone="dim">Se {email.trim()} è registrata, fra poco riceverai un codice di 6 cifre.</Text>
      <Field label="Codice" testID="code" value={code} onChangeText={setCode} keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code" maxLength={6} />
      <Field label="Nuova password" testID="password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="new-password" textContentType="newPassword" hint="Almeno 8 caratteri." error={error} />
      <Button testID="submit" title="Cambia password" busy={busy} disabled={code.length < 6 || password.length < 8} onPress={() => void save()} />
      <Button kind="plain" title="Rimanda il codice" onPress={() => void send()} />
    </Screen>
  );
}
