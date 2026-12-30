import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { radius } from '@/theme';
import { CLUB_TONES, ClubBackdrop, type ClubTone } from './ClubBackdrop';

/** Un riquadro con la stoffa della maglia: apre le pagine dei ricordi, bacheca e stagioni. */
export function ClubBanner({ tone, children }: { tone: ClubTone; children: ReactNode }) {
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  return (
    <View
      onLayout={(e) => setBox({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
      style={{ borderRadius: radius.surface, overflow: 'hidden', backgroundColor: CLUB_TONES[tone].base, padding: 20, gap: 12 }}>
      {box && <ClubBackdrop tone={tone} width={box.width} height={box.height} leaves={0.42} />}
      {children}
    </View>
  );
}
