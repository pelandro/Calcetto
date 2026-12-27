import { useMutation, useMutationState } from '@tanstack/react-query';
import { Pressable, StyleSheet, View } from 'react-native';
import { RSVP, type RsvpVars } from '@/data/actions';
import type { Rsvp } from '@/domain/types';
import type { AppError } from '@/lib/errors';
import { tick } from '@/lib/haptics';
import { useCurrentLeague } from '@/state/session';
import { radius, useTheme } from '@/theme';
import { useOnline, useToast } from '@/ui/feedback';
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
      <View accessibilityRole="radiogroup" accessibilityLabel="La tua risposta" style={{ flexDirection: 'row', gap: 8 }}>
        {(['going', 'maybe', 'out'] as const).map((r) => {
          const on = value === r;
          const fill = on ? (r === 'going' ? c.accent : r === 'maybe' ? c.text : c.warm) : 'transparent';
          return (
            <Pressable
              key={r}
              testID={`rsvp-${r}`}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={RSVP_LABEL[r]}
              onPress={() => {
                if (on) return;
                tick();
                m.mutate({ leagueId: league.id, matchId, memberId: me.id, response: r });
              }}
              style={({ pressed }) => [styles.option, { backgroundColor: fill, borderColor: on ? fill : c.chalkStrong }, r === 'maybe' && { flex: 0.8 }, pressed && { opacity: 0.7 }]}>
              <Text v="smallStrong" numberOfLines={1} maxFontSizeMultiplier={1.25} style={{ color: on ? (r === 'maybe' ? c.bg : c.onAccent) : c.text }}>{RSVP_LABEL[r]}</Text>
            </Pressable>
          );
        })}
      </View>
      {queued && <Text v="small" tone="dim">La risposta parte appena torni online.</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  option: { flex: 1, minHeight: 48, borderRadius: radius.control, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
});
