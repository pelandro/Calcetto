import { useState } from 'react';
import { SocialSignIn } from '@/components/SocialSignIn';
import { type AppError, toAppError, unwrap } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

export default function SignUp() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'form' | 'confirm'>('form');
  const [error, setError] = useState<AppError | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(toAppError(e));
    }
    setBusy(false);
  };

  const submit = () =>
    run(async () => {
      const { session } = await unwrap(supabase.auth.signUp({ email: email.trim(), password, options: { data: { full_name: name.trim() } } }));
      // con la sessione la navigazione prosegue da sola; senza, il progetto chiede di confermare l'email
      if (!session) setStep('confirm');
    });

  if (step === 'confirm') {
    return (
      <Screen>
        <Text>Ti abbiamo mandato un codice di 6 cifre a {email.trim()}. Scrivilo qui.</Text>
        <Field label="Codice" value={code} onChangeText={setCode} keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code" maxLength={6} error={error?.message} />
        <Button title="Conferma" busy={busy} disabled={code.length < 6} onPress={() => void run(() => unwrap(supabase.auth.verifyOtp({ email: email.trim(), token: code, type: 'signup' })))} />
        <Button kind="plain" title="Rimanda il codice" onPress={() => void run(() => unwrap(supabase.auth.resend({ type: 'signup', email: email.trim() })))} />
      </Screen>
    );
  }

  return (
    <Screen contentStyle={{ gap: 18 }}>
      <Field label="Nome e cognome" testID="name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" maxLength={60} hint="Il soprannome lo scegli dopo." />
      <Field label="Email" testID="email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
      <Field label="Password" testID="password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="new-password" textContentType="newPassword" hint="Almeno 8 caratteri." error={error?.message} />
      <Button testID="submit" title="Crea account" busy={busy} disabled={!name.trim() || !email.includes('@') || password.length < 8} onPress={() => void submit()} />
      <SocialSignIn />
    </Screen>
  );
}
