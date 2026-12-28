import { router } from 'expo-router';
import { useState } from 'react';
import { SocialSignIn } from '@/components/SocialSignIn';
import { toAppError, unwrap } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { Screen } from '@/ui/Screen';

export default function SignIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy || !email || !password) return;
    setBusy(true);
    setError(null);
    try {
      await unwrap(supabase.auth.signInWithPassword({ email: email.trim(), password }));
    } catch (e) {
      setError(toAppError(e).message);
    }
    setBusy(false);
  };

  return (
    <Screen contentStyle={{ gap: 18 }}>
      <Field label="Email" testID="email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="username" />
      <Field label="Password" testID="password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="current-password" textContentType="password" error={error} onSubmitEditing={() => void submit()} returnKeyType="go" />
      <Button testID="submit" title="Accedi" busy={busy} disabled={!email || !password} onPress={() => void submit()} />
      <Button kind="plain" title="Password dimenticata?" onPress={() => router.push({ pathname: '/reset', params: { email } })} />
      <SocialSignIn />
    </Screen>
  );
}
