import { onlineManager } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FullWindowOverlay } from 'react-native-screens';
import { success, warning } from '@/lib/haptics';
import { radius, useTheme } from '@/theme';
import { Foliage } from '@/components/club/Foliage';
import { Button } from './Button';
import { Icon, type IconName } from './icons';
import { Text } from './Text';

// ---------------------------------------------------------------- toast

type Tone = 'ok' | 'error';
const ToastCtx = createContext<(message: string, tone?: Tone) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

/** Su iOS fogli e schermate a tutto schermo stanno in una finestra sopra l'app: l'avviso deve stare sopra anche a quelli. */
function Above({ children }: { children: ReactNode }) {
  return Platform.OS === 'ios' ? <FullWindowOverlay unstable_accessibilityContainerViewIsModal={false}>{children}</FullWindowOverlay> : children;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<{ id: number; message: string; tone: Tone } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const show = useCallback((message: string, tone: Tone = 'ok') => {
    if (tone === 'ok') success();
    else warning();
    AccessibilityInfo.announceForAccessibility(message);
    setToast({ id: Date.now(), message, tone });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), tone === 'ok' ? 2600 : 4800);
  }, []);

  return (
    <ToastCtx.Provider value={show}>
      {children}
      {toast && (
        <Above>
          <Animated.View key={toast.id} entering={FadeInDown.duration(180)} exiting={FadeOutDown.duration(160)} style={[styles.toastWrap, { bottom: insets.bottom + 92, pointerEvents: 'box-none' }]}>
            <Pressable
              testID="toast"
              onPress={() => setToast(null)}
              style={[styles.toast, { backgroundColor: toast.tone === 'ok' ? c.text : c.dangerFill }]}>
              <Icon name={toast.tone === 'ok' ? 'check' : 'close'} size={18} color={toast.tone === 'ok' ? c.bg : '#FFFFFF'} />
              <Text v="smallStrong" style={{ flexShrink: 1, color: toast.tone === 'ok' ? c.bg : '#FFFFFF' }}>{toast.message}</Text>
            </Pressable>
          </Animated.View>
        </Above>
      )}
    </ToastCtx.Provider>
  );
}

// ---------------------------------------------------------------- stati

export const useOnline = () => useSyncExternalStore((cb) => onlineManager.subscribe(cb), () => onlineManager.isOnline(), () => true);

export function OfflineBanner() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  if (useOnline()) return null;
  return (
    <View accessibilityLiveRegion="polite" style={[styles.offline, { backgroundColor: c.raised, paddingTop: insets.top + 6 }]}>
      <Icon name="offline" size={16} color={c.text} />
      <Text v="smallStrong">Sei offline. Vedi gli ultimi dati salvati.</Text>
    </View>
  );
}

export function Empty({ icon, title, body, action, onAction }: { icon: IconName; title: string; body: string; action?: string; onAction?: () => void }) {
  const { c } = useTheme();
  return (
    <View style={[styles.empty, { backgroundColor: c.surface }]}>
      {/* le foglie dello stemma, tenui, in un angolo: un vuoto che resta della squadra */}
      <Foliage width={130} style={styles.leaves} />
      <View style={[styles.emptyIcon, { backgroundColor: c.raised }]}><Icon name={icon} size={22} color={c.text} /></View>
      <View style={{ gap: 4 }}>
        <Text v="label">{title}</Text>
        <Text v="small" tone="dim">{body}</Text>
      </View>
      {action && onAction && <Button small title={action} onPress={onAction} style={{ alignSelf: 'flex-start' }} />}
    </View>
  );
}

export function LoadError({ onRetry }: { onRetry: () => void }) {
  return <Empty icon="offline" title="Non riesco a caricare" body="Controlla la connessione e riprova." action="Riprova" onAction={onRetry} />;
}

export interface Loadable { data?: unknown; isError: boolean; isPaused?: boolean; refetch: () => unknown }

/**
 * Attesa di uno o piu' dati: il segnaposto finche' c'e' speranza, poi un messaggio con "Riprova".
 * Senza rete la richiesta resta in pausa: anche quello va detto, non lasciato lampeggiare all'infinito.
 */
export function Loading({ of, children }: { of: Loadable | Loadable[]; children: ReactNode }) {
  const stuck = [of].flat().filter((q) => q.data === undefined && (q.isError || q.isPaused));
  return stuck.length ? <LoadError onRetry={() => stuck.forEach((q) => void q.refetch())} /> : children;
}

/** Segnaposto con l'ingombro del contenuto che sta arrivando. */
export function Skeleton({ height, width = '100%', round }: { height: number; width?: number | `${number}%`; round?: boolean }) {
  const { c } = useTheme();
  const still = useReducedMotion();
  const o = useSharedValue(1);
  useEffect(() => {
    if (!still) o.value = withRepeat(withTiming(0.45, { duration: 800 }), -1, true);
  }, [o, still]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View accessibilityLabel="Caricamento" style={[{ height, width, borderRadius: round ? height / 2 : radius.surface, backgroundColor: c.surface }, style]} />;
}

const styles = StyleSheet.create({
  toastWrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center', zIndex: 50 },
  toast: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 24, maxWidth: 480 },
  offline: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingBottom: 8 },
  empty: { borderRadius: radius.surface, padding: 20, gap: 14, overflow: 'hidden' },
  leaves: { position: 'absolute', right: -18, top: 0, opacity: 0.28, transform: [{ rotate: '180deg' }], pointerEvents: 'none' },
  emptyIcon: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
});
