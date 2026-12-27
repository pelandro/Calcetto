import { useQuery } from '@tanstack/react-query';
import * as AppleAuthentication from 'expo-apple-authentication';
import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Platform, View } from 'react-native';
import { env } from '@/lib/env';
import { toAppError, unwrap } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { radius, useTheme } from '@/theme';
import { Button } from '@/ui/Button';
import { useToast } from '@/ui/feedback';
import { Text } from '@/ui/Text';

const REDIRECT = 'terzotempo://auth';

/** Mostra solo gli accessi davvero attivi nel progetto Supabase. */
export function SocialSignIn() {
  const { isDark, c } = useTheme();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const enabled = useQuery({
    queryKey: ['auth-settings'],
    staleTime: Infinity,
    queryFn: async () => {
      const r = await fetch(`${env.supabaseUrl}/auth/v1/settings`, { headers: { apikey: env.supabaseKey } });
      return ((await r.json()) as { external: Record<string, boolean> }).external;
    },
  }).data;
  if (Platform.OS === 'web' || (!enabled?.apple && !enabled?.google)) return null;

  const guard = (fn: () => Promise<void>) => async () => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      if ((e as { code?: string }).code !== 'ERR_REQUEST_CANCELED') toast(toAppError(e).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const apple = guard(async () => {
    const nonce = randomUUID();
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
      nonce: await digestStringAsync(CryptoDigestAlgorithm.SHA256, nonce),
    });
    const { user } = await unwrap(supabase.auth.signInWithIdToken({ provider: 'apple', token: credential.identityToken!, nonce }));
    // Apple comunica il nome solo la prima volta: se non lo si salva ora, e' perso
    const name = [credential.fullName?.givenName, credential.fullName?.familyName].filter(Boolean).join(' ');
    if (name && user) await supabase.from('profiles').update({ full_name: name.slice(0, 60) }).eq('id', user.id).eq('full_name', '');
  });

  const browser = (provider: 'google' | 'apple') =>
    guard(async () => {
      const { url } = await unwrap(supabase.auth.signInWithOAuth({ provider, options: { redirectTo: REDIRECT, skipBrowserRedirect: true } }));
      const res = await WebBrowser.openAuthSessionAsync(url!, REDIRECT);
      if (res.type !== 'success') return;
      const code = new URL(res.url).searchParams.get('code');
      if (code) await unwrap(supabase.auth.exchangeCodeForSession(code));
    });

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 6 }}>
        <View style={{ flex: 1, height: 1, backgroundColor: c.chalk }} />
        <Text v="small" tone="dim">oppure</Text>
        <View style={{ flex: 1, height: 1, backgroundColor: c.chalk }} />
      </View>
      {enabled.apple && Platform.OS === 'ios' && (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={isDark ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
          cornerRadius={radius.control}
          style={{ height: 52 }}
          onPress={() => void apple()}
        />
      )}
      {enabled.apple && Platform.OS === 'android' && <Button kind="secondary" title="Continua con Apple" busy={busy} onPress={() => void browser('apple')()} />}
      {enabled.google && <Button kind="secondary" title="Continua con Google" busy={busy} onPress={() => void browser('google')()} />}
    </View>
  );
}
