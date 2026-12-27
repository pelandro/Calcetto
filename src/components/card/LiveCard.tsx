import { useEffect, type ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { ClipPath, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { CARD_H, CARD_W, CORNER, lunettaPath } from './geometry';
import { PlayerCard } from './PlayerCard';

const SHAPE = lunettaPath(CARD_W, CARD_H, CORNER);

/** La carta in mano: si inclina seguendo il dito e la luce ci scorre sopra. Con `flip` entra girandosi. */
export function LiveCard({ flip, ...props }: ComponentProps<typeof PlayerCard> & { flip?: boolean }) {
  const still = useReducedMotion();
  const { width } = props;
  const h = (width * CARD_H) / CARD_W;
  const rx = useSharedValue(0);
  const ry = useSharedValue(0);
  const enter = useSharedValue(flip && !still ? 1 : 0);

  useEffect(() => {
    if (flip && !still) enter.value = withDelay(250, withTiming(0, { duration: 850, easing: Easing.out(Easing.cubic) }));
  }, [enter, flip, still]);

  const pan = Gesture.Pan()
    .minDistance(4)
    .enabled(!still)
    .onUpdate((e) => {
      ry.value = Math.max(-1, Math.min(1, (e.x - width / 2) / (width / 2)));
      rx.value = Math.max(-1, Math.min(1, (e.y - h / 2) / (h / 2)));
    })
    .onFinalize(() => {
      ry.value = withSpring(0, { damping: 14 });
      rx.value = withSpring(0, { damping: 14 });
    });

  const card = useAnimatedStyle(() => ({
    opacity: enter.value > 0.98 ? 0 : 1,
    transform: [
      { perspective: 900 },
      { rotateX: `${-rx.value * 11}deg` },
      { rotateY: `${ry.value * 14 + enter.value * 100}deg` },
      { scale: 1 - enter.value * 0.18 },
    ],
  }));
  const shine = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.abs(ry.value) + Math.abs(rx.value) + enter.value) * 0.55,
    transform: [{ translateX: (ry.value - enter.value * 1.6) * width * 0.7 }],
  }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[{ width, height: h }, card]}>
        <PlayerCard {...props} />
        <View style={[StyleSheet.absoluteFill, { overflow: 'hidden', pointerEvents: 'none' }]}>
          <Animated.View style={[StyleSheet.absoluteFill, shine]}>
            <Svg width={width} height={h} viewBox={`0 0 ${CARD_W} ${CARD_H}`}>
              <Defs>
                <LinearGradient id="shine" x1="0" y1="0" x2="1" y2="0.35">
                  <Stop offset="0.3" stopColor="#fff" stopOpacity={0} />
                  <Stop offset="0.5" stopColor="#fff" stopOpacity={0.75} />
                  <Stop offset="0.7" stopColor="#fff" stopOpacity={0} />
                </LinearGradient>
                <ClipPath id="shape"><Path d={SHAPE} /></ClipPath>
              </Defs>
              <Rect width={CARD_W} height={CARD_H} fill="url(#shine)" clipPath="url(#shape)" />
            </Svg>
          </Animated.View>
        </View>
      </Animated.View>
    </GestureDetector>
  );
}
