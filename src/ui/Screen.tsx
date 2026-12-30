import type { ReactNode } from 'react';
import { useState } from 'react';
import { RefreshControl, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';
import { refreshAll } from '@/data/actions';
import { space, useTheme } from '@/theme';
import { Text } from './Text';

interface Props {
  children: ReactNode;
  /** Titolo grande nel contenuto, per le schede principali senza barra di navigazione. */
  title?: string;
  actions?: ReactNode;
  /** Sostituisce titolo e azioni quando la testata e' interattiva. */
  header?: ReactNode;
  footer?: ReactNode;
  refresh?: boolean;
  /** Si sta mostrando il segnaposto: quando arriva il contenuto, entra in dissolvenza invece di comparire di colpo. */
  loading?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
}

export function Screen({ children, title, actions, header, footer, refresh, loading, contentStyle }: Props) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const [pulling, setPulling] = useState(false);
  const isTab = title !== undefined;
  // solo se si e' davvero aspettato: con i dati gia' in memoria la schermata si apre e basta
  const [waited, setWaited] = useState(!!loading);
  if (loading && !waited) setWaited(true);
  const gap = StyleSheet.flatten([styles.content, contentStyle])?.gap;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior={isTab ? 'never' : 'automatic'}
        keyboardShouldPersistTaps="handled"
        bottomOffset={24}
        showsVerticalScrollIndicator={false}
        refreshControl={
          refresh ? (
            <RefreshControl
              refreshing={pulling}
              tintColor={c.accentInk}
              colors={[c.onPrimary]}
              progressBackgroundColor={c.primary}
              progressViewOffset={isTab ? insets.top : 0}
              onRefresh={() => {
                setPulling(true);
                void refreshAll(qc).finally(() => setPulling(false));
              }}
            />
          ) : undefined
        }
        contentContainerStyle={[
          styles.content,
          isTab && { paddingTop: insets.top + 10 },
          { paddingBottom: footer ? 32 : insets.bottom + (isTab ? 100 : 40) },
          contentStyle,
        ]}>
        {isTab && (
          <View style={styles.header}>
            {header ?? (
              <>
                <Text v="title" style={{ flex: 1 }} numberOfLines={1} adjustsFontSizeToFit>{title}</Text>
                {actions}
              </>
            )}
          </View>
        )}
        {waited && !loading ? <Animated.View entering={FadeIn.duration(280)} style={{ gap }}>{children}</Animated.View> : children}
      </KeyboardAwareScrollView>
      {/* senza barra di navigazione il contenuto scorrerebbe sotto l'ora e la batteria */}
      {isTab && <View pointerEvents="none" style={[styles.statusBar, { height: insets.top, backgroundColor: c.bg }]} />}
      {footer}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: space.xl, paddingTop: 12, gap: 24, width: '100%', maxWidth: 640, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 48, marginBottom: -8 },
  statusBar: { position: 'absolute', top: 0, left: 0, right: 0 },
});
