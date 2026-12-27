import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import * as SystemUI from 'expo-system-ui';
import { AsyncStorage } from '@/lib/storage';
import { palettes, type Colors } from './tokens';

export * from './tokens';

export type ThemeMode = 'dark' | 'light' | 'system';
const KEY = 'tt.theme';

interface Theme {
  c: Colors;
  isDark: boolean;
  mode: ThemeMode;
  setMode: (m: ThemeMode) => void;
}

const Ctx = createContext<Theme | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [mode, set] = useState<ThemeMode>('dark');

  useEffect(() => {
    void AsyncStorage.getItem(KEY).then((v) => (v === 'light' || v === 'system') && set(v));
  }, []);

  const setMode = useCallback((m: ThemeMode) => {
    set(m);
    void AsyncStorage.setItem(KEY, m);
  }, []);

  const isDark = mode === 'system' ? system !== 'light' : mode === 'dark';
  const c = isDark ? palettes.dark : palettes.light;
  useEffect(() => void SystemUI.setBackgroundColorAsync(c.bg), [c.bg]);

  const value = useMemo(() => ({ c, isDark, mode, setMode }), [c, isDark, mode, setMode]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme() {
  const t = useContext(Ctx);
  if (!t) throw new Error('ThemeProvider mancante');
  return t;
}
