import { useMutation, useMutationState } from '@tanstack/react-query';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { RSVP, type RsvpVars } from '@/data/actions';
import type { Rsvp } from '@/domain/types';
import type { AppError } from '@/lib/errors';
import { tick } from '@/lib/haptics';
import { useCurrentLeague } from '@/state/session';
import { radius, useTheme } from '@/theme';
import { useOnline, useToast } from '@/ui/feedback';
import { usePop } from '@/ui/motion';
import { Text } from '@/ui/Text';

export const RSVP_LABEL: Record<Rsvp, string> = { going: 'Ci sono', maybe: 'Forse', out: 'Non ci sono' };

/** Le tre risposte alla convocazione. Funziona anche offline: parte appena torna la rete. */
export function RsvpButtons({ matchId, value }: { matchId: string; value: Rsvp | null }) {
  const { c } = useTheme();
  const { league, me } = useCurrentLeague();
  const toast = useToast();
  const online = useOnline();
  const m = useMutation<unknown, AppError, RsvpVars>({ mutationKey: RSVP, onError: (e) => toast(e.message, 'error') });
  const waiting = useMutationState({ filters: { mutationKey: RSVP, status: 'pending' }, select: (x) => x.state.variables as RsvpVars });
  const queued = !online && waiting.some((v) => v?.matchId === matchId);

  return (
    <View style={{ gap: 8 }}>
      <View accessibilityRole="radiogroup" accessibilityLabel="La tua risposta" style={{ flexDirection: 'row', gap: 6 }}>
        {(['going', 'maybe', 'out'] as const).map((r) => {
          const on = value === r;
          const fill = !on ? c.raised : r === 'going' ? c.good : r === 'maybe' ? c.text : c.warm;
          const ink = !on ? c.text : r === 'going' ? c.onGood : c.bg;
          return (
            <Option
              key={r}
              r={r}
              on={on}
              fill={fill}
              ink={ink}
              onPress={() => {
                if (on) return;
                tick();
                m.mutate({ leagueId: league.id, matchId, memberId: me.id, response: r });
              }}
            />
          );
        })}
      </View>
      {queued && <Text v="small" tone="dim">La risposta parte appena torni online.</Text>}
    </View>
  );
}

/** Una risposta: il colore arriva sfumando e la scelta fa un piccolo rimbalzo. */
function Option({ r, on, fill, ink, onPress }: { r: Rsvp; on: boolean; fill: string; ink: string; onPress: () => void }) {
  const still = useReducedMotion();
  const pop = usePop(on, 1.08);
  return (
    <Animated.View style={[{ flex: r === 'maybe' ? 0.75 : r === 'out' ? 1.2 : 0.95 }, pop]}>
      <Pressable
        testID={`rsvp-${r}`}
        accessibilityRole="radio"
        accessibilityState={{ checked: on }}
        accessibilityLabel={RSVP_LABEL[r]}
        onPress={onPress}
        style={({ pressed }) => pressed && { opacity: 0.7 }}>
        <Animated.View style={[styles.option, { backgroundColor: fill, transitionProperty: 'backgroundColor', transitionDuration: still ? 0 : 220 }]}>
          <Text v="smallStrong" numberOfLines={1} maxFontSizeMultiplier={1.25} style={{ color: ink }}>{RSVP_LABEL[r]}</Text>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

/** La riga d'oro sopra le risposte, finche' non hai detto niente. */
export function YourTurn({ children }: { children: string }) {
  const { c } = useTheme();
  return (
    <View style={{ alignSelf: 'flex-start', backgroundColor: c.accent, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4, marginLeft: 4 }}>
      <Text v="smallStrong" tone="onAccent">{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  option: { minHeight: 48, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
});
