import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { LayoutAnimationConfig, LinearTransition, ZoomIn } from 'react-native-reanimated';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { placesOf, type Lineup } from '@/domain/lineup';
import { ROLE_NAME } from '@/domain/roles';
import { useLeagueData } from '@/state/league-data';
import { club, font } from '@/theme';
import { Avatar } from '@/ui/Avatar';
import { Text } from '@/ui/Text';

const W = 326;
const IN = 11;
const LINE = { fill: 'none', stroke: '#FFFFFF', strokeOpacity: 0.5, strokeWidth: 2 } as const;

/** La nostra meta' campo vista dall'alto, con la porta in basso: righe del sintetico, area, cerchio di meta' campo. */
function Grass({ w, h }: { w: number; h: number }) {
  const m = w / 2;
  const y = h - IN;
  return (
    <>
      {[0, 1, 2, 3, 4].map((i) => <Rect key={i} y={(i * h) / 5} width={w} height={h / 10} fill={club.grassStripe} />)}
      <G {...LINE}>
        <Rect x={IN} y={IN} width={w - IN * 2} height={h - IN * 2} rx={3} />
        <Path d={`M${m - 40} ${IN}A40 40 0 0 0 ${m + 40} ${IN}`} />
        <Path d={`M${m - 88} ${y}A62 62 0 0 1 ${m - 26} ${y - 62}H${m + 26}A62 62 0 0 1 ${m + 88} ${y}`} />
        <Circle cx={m} cy={y - 62} r={1.5} fill="#FFFFFF" />
      </G>
    </>
  );
}

/** Quanto viene alto il campo in piedi, per una data larghezza. */
export const pitchHeight = (places: { y: number }[], width: number) => ((44 + new Set(places.map((p) => p.y)).size * 76) * width) / W;

/**
 * La nostra squadra in campo. In piedi con i nomi, dove si legge e si tocca; coricata e piccola in Home,
 * dove basta un'occhiata per capire chi c'e' e quanti posti restano.
 */
export function Pitch({ lineup, maybe = 0, small, selected, onSpot }: {
  lineup: Lineup;
  /** In forse: occupano i primi posti liberi con un punto interrogativo. */
  maybe?: number;
  small?: boolean;
  /** Posto evidenziato mentre si sistema la formazione. */
  selected?: number;
  onSpot?: (spot: number) => void;
}) {
  const { member, name, avatarUrl } = useLeagueData();
  const [w, setW] = useState(0);
  const places = placesOf(lineup.formation);
  const widest = Math.max(...places.map((p) => places.filter((q) => q.y === p.y).length));
  const [vw, vh] = small ? [W, 196] : [W, pitchHeight(places, W)];
  const k = w / W;
  const size = (small ? Math.min(38, 168 / widest) : widest > 5 ? 38 : 44) * Math.min(1.25, k);
  // in piedi si attacca verso l'alto, e sotto il portiere resta il posto per il nome, che non rimpicciolisce col campo; coricata, verso destra
  const [top, bottom] = [IN * k + 6 + size / 2, vh * k - IN * k - 22 - size / 2];
  const at = (p: { x: number; y: number }) => (small ? { x: (34 + (1 - p.y) * (W - 74)) * k, y: (12 + p.x * (vh - 24)) * k } : { x: (8 + p.x * (W - 16)) * k, y: top + p.y * (bottom - top) });
  const free = lineup.field.flatMap((id, i) => (id ? [] : [i]));
  const unsure = new Set([...free.filter((i) => i > 0), ...free.filter((i) => i === 0)].slice(0, maybe));
  const here = lineup.field.flatMap((id, i) => (id ? [`${name(id)}, ${ROLE_NAME[places[i].role].toLowerCase()}`] : []));

  return (
    <View
      {...(!onSpot && { accessible: true, accessibilityLabel: here.length ? `Modulo ${lineup.formation}. In campo ${here.join('; ')}` : 'Non ha ancora confermato nessuno' })}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={[styles.pitch, { aspectRatio: vw / vh }]}>
      {w > 0 && (
        <>
          <Svg width={w} height={vh * k} viewBox={`0 0 ${vw} ${vh}`} style={StyleSheet.absoluteFill}>
            {small ? <G transform={`translate(${vw} 0) rotate(90)`}><Grass w={vh} h={vw} /></G> : <Grass w={vw} h={vh} />}
          </Svg>
          {/* chi conferma a schermata aperta compare al suo posto; quelli che c'erano gia' stanno fermi */}
          <LayoutAnimationConfig skipEntering>
          {places.map((p, i) => {
            const id = lineup.field[i];
            const { x, y } = at(p);
            const on = selected === i;
            const box = small ? size : Math.min(84, (W - 16) / widest) * k;
            return (
              <Animated.View key={id ?? `posto-${i}`} entering={id ? ZoomIn.duration(280) : undefined} layout={LinearTransition.duration(220)} style={{ position: 'absolute', left: x - box / 2, top: y - size / 2, width: box }}>
                <Pressable
                  testID={id ? `on-${name(id)}` : `spot-${i}`}
                  disabled={!onSpot}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${id ? name(id) : 'Posto libero'}, ${ROLE_NAME[p.role].toLowerCase()}`}
                  onPress={() => onSpot?.(i)}
                  style={({ pressed }) => [{ alignItems: 'center', gap: 2 }, pressed && { opacity: 0.6 }]}>
                  <View style={[styles.spot, { width: size, height: size, borderRadius: size }, id ? { borderColor: on ? club.white : club.goldLight } : unsure.has(i) ? { borderColor: club.goldLight } : [styles.free, on && { borderColor: club.white }], on && { borderWidth: 4 }]}>
                    {id ? <Avatar member={member(id)} size={size - (on ? 8 : 4)} shirt={p.role === 'POR' ? 'keeper' : 'field'} /> : (
                      <Text allowFontScaling={false} style={{ fontFamily: font.semibold, fontSize: size * (unsure.has(i) ? 0.44 : 0.27), lineHeight: size * 0.6, color: unsure.has(i) || on ? club.goldLight : '#FFFFFF' }}>{unsure.has(i) ? '?' : small ? '' : p.role}</Text>
                    )}
                    {/* con la foto il numero sta in un bollino, come sulla carta */}
                    {!small && !!id && member(id)?.shirt_number != null && !!avatarUrl(member(id)) && (
                      <View style={styles.badge}><Text allowFontScaling={false} style={styles.badgeText}>{member(id)!.shirt_number}</Text></View>
                    )}
                  </View>
                  {!small && <Text v="tiny" numberOfLines={1} maxFontSizeMultiplier={1.15} style={[styles.name, on && styles.chosen]}>{id ? name(id) : ' '}</Text>}
                </Pressable>
              </Animated.View>
            );
          })}
          </LayoutAnimationConfig>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pitch: { width: '100%', borderRadius: 18, overflow: 'hidden', backgroundColor: club.grass },
  spot: { alignItems: 'center', justifyContent: 'center', borderWidth: 2, backgroundColor: club.grassStripe },
  free: { borderStyle: 'dashed', borderColor: 'rgba(255, 255, 255, 0.8)' },
  name: { color: '#FFFFFF', fontFamily: font.semibold, maxWidth: '100%' },
  chosen: { color: club.black, backgroundColor: club.goldLight, borderRadius: 6, paddingHorizontal: 5, overflow: 'hidden' },
  badge: { position: 'absolute', right: -7, bottom: -3, minWidth: 19, height: 19, borderRadius: 10, paddingHorizontal: 3, alignItems: 'center', justifyContent: 'center', backgroundColor: club.goldLight },
  badgeText: { fontFamily: font.numberBold, fontSize: 14, lineHeight: 17, color: club.black, includeFontPadding: false },
});
