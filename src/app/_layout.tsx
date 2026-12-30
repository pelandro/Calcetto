import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Crash } from '@/components/Crash';
import { registerOfflineMutations } from '@/data/actions';
import { isConfigured } from '@/lib/env';
import { sendPendingError, watchErrors } from '@/lib/report';
import { CACHE_VERSION, PERSIST_MAX_AGE, persister, queryClient, shouldPersist } from '@/lib/query';
import { LeagueDataProvider } from '@/state/league-data';
import { SessionProvider, useSession } from '@/state/session';
import { usePushNavigation } from '@/state/usePushNavigation';
import { font, ThemeProvider, useTheme } from '@/theme';
import { FONTS } from '@/theme/fonts';
import { Button } from '@/ui/Button';
import { LoadError, OfflineBanner, ToastProvider, useOnline } from '@/ui/feedback';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

void SplashScreen.preventAutoHideAsync();
registerOfflineMutations(queryClient);
watchErrors();

export { Crash as ErrorBoundary };

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(FONTS);
  if (!fontsLoaded && !fontError) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardProvider>
        <PersistQueryClientProvider
          client={queryClient}
          persistOptions={{ persister, maxAge: PERSIST_MAX_AGE, buster: CACHE_VERSION, dehydrateOptions: { shouldDehydrateQuery: shouldPersist } }}
          // risposte e pagelle date offline partono appena la cache e' di nuovo in memoria
          onSuccess={() => void queryClient.resumePausedMutations()}>
          <ThemeProvider>
            <SessionProvider>
              <LeagueDataProvider>
                <ToastProvider>
                  <Navigation />
                </ToastProvider>
              </LeagueDataProvider>
            </SessionProvider>
          </ThemeProvider>
        </PersistQueryClientProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}

function Navigation() {
  const { c, isDark } = useTheme();
  const s = useSession();
  const insets = useSafeAreaInsets();
  const online = useOnline();
  const signedIn = !!s.session;
  const loaded = s.ready && (!signedIn || (!!s.profile && !!s.leagues));
  const onboarded = !!s.profile?.onboarded_at;
  const inLeague = signedIn && onboarded && !!s.leagues?.length;
  usePushNavigation(inLeague);
  useEffect(() => { if (signedIn) void sendPendingError(); }, [signedIn]);

  useEffect(() => {
    if (loaded || s.loadError || !isConfigured) void SplashScreen.hideAsync();
  }, [loaded, s.loadError]);

  if (!isConfigured) return <NotConfigured />;
  if (!loaded) {
    if (!s.loadError) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
    return (
      <Screen title="Ognissanti FC">
        <LoadError onRetry={() => void queryClient.invalidateQueries()} />
        <Button kind="plain" title="Esci dall'account" onPress={() => void s.signOut()} />
      </Screen>
    );
  }

  const sheet = { presentation: 'formSheet', sheetAllowedDetents: 'fitToContents', sheetGrabberVisible: true, sheetCornerRadius: 32, headerShown: false, contentStyle: { backgroundColor: c.bg } } as const;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <OfflineBanner />
      {/* l'avviso «sei offline» copre gia' la zona della fotocamera: le schermate sotto non la devono contare di nuovo */}
      <SafeAreaInsetsContext.Provider value={online ? insets : { ...insets, top: 0 }}>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.bg },
          headerTintColor: c.text,
          headerTitleStyle: { fontFamily: font.semibold, fontSize: 17 },
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: c.bg },
        }}>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="(auth)/welcome" options={{ headerShown: false }} />
          <Stack.Screen name="(auth)/sign-in" options={{ title: 'Accedi' }} />
          <Stack.Screen name="(auth)/sign-up" options={{ title: 'Crea account' }} />
          <Stack.Screen name="(auth)/reset" options={{ title: 'Password dimenticata' }} />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && !onboarded}>
          <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={inLeague}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="match/new" options={{ title: 'Nuova partita' }} />
          <Stack.Screen name="match/[id]/index" options={{ title: '' }} />
          <Stack.Screen name="match/[id]/edit" options={{ title: 'Modifica partita' }} />
          <Stack.Screen name="match/[id]/teams" options={{ title: 'Formazione' }} />
          <Stack.Screen name="match/[id]/result" options={{ title: 'Risultato' }} />
          <Stack.Screen name="match/[id]/vote" options={{ title: 'Pagelle' }} />
          <Stack.Screen name="match/[id]/reveal" options={{ headerShown: false, presentation: 'fullScreenModal', animation: 'fade' }} />
          <Stack.Screen name="match/[id]/roster" options={{ title: 'Rispondi per qualcuno' }} />
          <Stack.Screen name="match/[id]/friend" options={sheet} />
          <Stack.Screen name="match/[id]/dates" options={{ title: 'Quando si gioca' }} />
          <Stack.Screen name="match/[id]/voting" options={{ title: 'Gestisci votazione' }} />
          <Stack.Screen name="match/[id]/votes" options={{ title: 'Chi ha votato cosa' }} />
          <Stack.Screen name="match/[id]/money" options={{ title: 'Quote' }} />
          <Stack.Screen name="player/[id]/index" options={{ title: '' }} />
          <Stack.Screen name="player/[id]/card" options={{ title: '' }} />
          <Stack.Screen name="player/[id]/matches" options={{ title: 'Partite giocate' }} />
          <Stack.Screen name="compare" options={{ title: 'Confronto' }} />
          <Stack.Screen name="notifications" options={{ title: 'Notifiche' }} />
          <Stack.Screen name="league/index" options={{ title: 'Gestione lega' }} />
          <Stack.Screen name="league/seasons" options={{ title: 'Stagioni' }} />
          <Stack.Screen name="league/money" options={{ title: 'Conti' }} />
          <Stack.Screen name="league/log" options={{ title: 'Registro modifiche' }} />
          <Stack.Screen name="league/member" options={sheet} />
          <Stack.Screen name="league/switch" options={sheet} />
          <Stack.Screen name="league/hall" options={{ title: 'Bacheca' }} />
          <Stack.Screen name="season/[id]/index" options={{ title: '' }} />
          <Stack.Screen name="season/[id]/recap" options={{ headerShown: false, presentation: 'fullScreenModal', animation: 'fade' }} />
          <Stack.Screen name="settings/index" options={{ title: 'Impostazioni' }} />
          <Stack.Screen name="settings/notifications" options={{ title: 'Notifiche' }} />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && onboarded}>
          <Stack.Screen name="start" options={{ headerShown: false }} />
          <Stack.Screen name="league/new" options={{ title: 'Nuova lega' }} />
          <Stack.Screen name="league/join" options={{ title: 'Entra in una lega' }} />
          <Stack.Screen name="settings/profile" options={{ title: 'Il tuo profilo' }} />
          <Stack.Screen name="settings/account" options={{ title: 'Account e privacy' }} />
        </Stack.Protected>
        <Stack.Screen name="join/[code]" options={{ headerShown: false }} />
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="prova-pannello" options={sheet} />
        <Stack.Screen name="prova-pannello-vecchio" options={sheet} />
        <Stack.Screen name="prova-carta" options={{ title: 'Carta' }} />
      </Stack>
      </SafeAreaInsetsContext.Provider>
    </View>
  );
}

function NotConfigured() {
  return (
    <Screen title="Manca il collegamento">
      <Text>Questa build non sa a quale progetto Supabase collegarsi. Copia .env.example in .env.local, inserisci indirizzo e chiave pubblica, poi riavvia.</Text>
    </Screen>
  );
}
