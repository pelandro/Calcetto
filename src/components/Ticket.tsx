import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '@/theme';
import { lunettaPath } from './card/geometry';

/** Superficie con gli angoli a lunetta: riservata alla prossima partita e ai tabellini. */
export function Ticket({ children, tone = 'surface' }: { children: ReactNode; tone?: 'surface' | 'accent' }) {
  const { c } = useTheme();
  const [size, setSize] = useState({ w: 0, h: 0 });
  const fill = tone === 'accent' ? c.accent : c.surface;
  const line = tone === 'accent' ? c.onAccent : c.chalkStrong;
  const { w, h } = size;
  return (
    <View onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} style={{ paddingHorizontal: 24, paddingVertical: 24 }}>
      {w > 0 && (
        <Svg width={w} height={h} style={{ position: 'absolute' }}>
          <Path d={lunettaPath(w, h, 18)} fill={fill} />
          <Path d={lunettaPath(w, h, 18, 9)} fill="none" stroke={line} strokeWidth={1.5} opacity={tone === 'accent' ? 0.5 : 0.7} />
        </Svg>
      )}
      {children}
    </View>
  );
}
