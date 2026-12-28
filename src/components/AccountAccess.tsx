import { useState } from 'react';
import { View } from 'react-native';
import { toAppError, unwrap } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/state/session';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { useToast } from '@/ui/feedback';
import { Text } from '@/ui/Text';

/** Cambiare email o password da dentro, senza passare da "Password dimenticata". */
export function AccountAccess() {
  const { session } = useSession();
  const toast = useToast();
  const email = session?.user.email ?? '';
  const [open, setOpen] = useState<'email' | 'password' | null>(null);
  const [password, setPassword] = useState('');
  const [next, setNext] = useState('');
  // l'indirizzo di partenza: dopo il cambio la sessione porta gia' quello nuovo
  const [from, setFrom] = useState<string | null>(null);
  const [oldCode, setOldCode] = useState('');
  const [newCode, setNewCode] = useState('');
  // il primo codice si consuma: se il secondo e' sbagliato, non va richiesto di nuovo
  const [oldDone, setOldDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const show = (what: typeof open) => {
    setOpen(what);
    setPassword('');
    setNext('');
    setFrom(null);
    setOldCode('');
    setNewCode('');
    setOldDone(false);
    setError(null);
  };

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

  const savePassword = () =>
    run(async () => {
      await unwrap(supabase.auth.updateUser({ password }));
      show(null);
      toast('Password cambiata');
    });

  const done = () => {
    show(null);
    toast('Email cambiata');
  };

  const changed = (now: string | undefined) => now?.toLowerCase() === next.trim().toLowerCase();

  const sendCodes = () =>
    run(async () => {
      const { user } = await unwrap(supabase.auth.updateUser({ email: next.trim() }));
      // un progetto che non chiede conferme la cambia subito
      if (changed(user.email)) done();
      else setFrom(email);
    });

  const confirmEmail = () =>
    run(async () => {
      if (!oldDone) {
        const first = await unwrap(supabase.auth.verifyOtp({ email: from!, token: oldCode, type: 'email_change' }));
        // un progetto che si accontenta di un codice ha gia' finito
        if (changed(first.user?.email)) return done();
        setOldDone(true);
      }
      await unwrap(supabase.auth.verifyOtp({ email: next.trim(), token: newCode, type: 'email_change' }));
      done();
    });

  if (open === 'password') {
    return (
      <View style={{ gap: 14 }}>
        <Field label="Nuova password" testID="new-password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="new-password" textContentType="newPassword" hint="Almeno 8 caratteri." error={error} />
        <Button testID="save-password" title="Salva la password" busy={busy} disabled={password.length < 8} onPress={() => void savePassword()} />
        <Button kind="plain" title="Lascia stare" onPress={() => show(null)} />
      </View>
    );
  }

  if (open === 'email') {
    return (
      <View style={{ gap: 14 }}>
        {!from ? (
          <>
            <Field label="Nuova email" testID="new-email" value={next} onChangeText={setNext} autoCapitalize="none" autoComplete="email" keyboardType="email-address" error={error} />
            <Button testID="send-email-codes" title="Mandami i codici" busy={busy} disabled={!next.includes('@') || next.trim().toLowerCase() === email.toLowerCase()} onPress={() => void sendCodes()} />
          </>
        ) : (
          <>
            <Text tone="dim">Per sicurezza abbiamo mandato due codici diversi: uno a {from}, uno a {next.trim()}. Servono tutti e due.</Text>
            {!oldDone && <Field label={`Codice arrivato a ${from}`} testID="old-code" value={oldCode} onChangeText={setOldCode} keyboardType="number-pad" textContentType="oneTimeCode" maxLength={6} />}
            <Field label={`Codice arrivato a ${next.trim()}`} testID="new-code" value={newCode} onChangeText={setNewCode} keyboardType="number-pad" textContentType="oneTimeCode" maxLength={6} error={error} />
            <Button testID="confirm-email" title="Cambia email" busy={busy} disabled={(!oldDone && oldCode.length < 6) || newCode.length < 6} onPress={() => void confirmEmail()} />
          </>
        )}
        <Button kind="plain" title="Lascia stare" onPress={() => show(null)} />
      </View>
    );
  }

  return (
    <View style={{ gap: 10 }}>
      <Button testID="change-email" kind="secondary" title="Cambia email" onPress={() => show('email')} />
      <Button testID="change-password" kind="secondary" title="Cambia password" onPress={() => show('password')} />
    </View>
  );
}
