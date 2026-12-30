import { useEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { useWindowDimensions, type View } from 'react-native';
import { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';

// Reanimated ferma da se' withTiming ed entrate per chi ha chiesto meno movimento: qui non serve controllarlo.

/** Un colpetto quando il valore cambia: la scelta e' arrivata. Alla prima apparizione, e quando si spegne, no. */
export function usePop(value: unknown, peak = 1.14) {
  const scale = useSharedValue(1);
  const before = useRef(value);
  useEffect(() => {
    if (before.current === value) return;
    before.current = value;
    if (value === false) return;
    scale.value = withSequence(withTiming(peak, { duration: 100 }), withTiming(1, { duration: 170 }));
  }, [value, peak, scale]);
  return useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
}

/** Vero da quando l'elemento e' entrato nello schermo: cio' che sta in fondo alla pagina si anima quando lo si vede. */
export function useOnScreen(ref: RefObject<ComponentRef<typeof View> | null>) {
  const { height } = useWindowDimensions();
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (seen) return;
    const t = setInterval(() => ref.current?.measureInWindow((_x, y) => { if (y < height - 80) setSeen(true); }), 200);
    return () => clearInterval(t);
  }, [seen, height, ref]);
  return seen;
}
