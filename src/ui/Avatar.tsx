import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import type { Member } from '@/domain/types';
import { useLeagueData } from '@/state/league-data';
import { club, faceColors, font, useTheme } from '@/theme';
import { NUM_LINE } from './Num';
import { Text } from './Text';

/** Due lettere distinguono Marco da Matteo: le iniziali di nome e cognome, o le prime due del soprannome. */
export function initialsOf(name: string) {
  const words = name.trim().split(/\s+/);
  if (words.length > 1) return (words[0].charAt(0) + words[words.length - 1].charAt(0)).toUpperCase();
  const [first = '', second = ''] = [...words[0]];
  return first.toUpperCase() + second.toLowerCase();
}

/** In campo chi non ha una foto porta la maglia: bianca, o nera se sta in porta. */
type Shirt = 'field' | 'keeper';
const SHIRT = { field: [club.white, club.maroon], keeper: [club.black, club.goldLight] } as const;

export function AvatarView({ name, seed, url, cacheKey, size, ring, shirt, number }: { name: string; seed?: string; url?: string; cacheKey?: string | null; size: number; ring?: string; shirt?: Shirt; number?: number | null }) {
  const { c, isDark } = useTheme();
  const [fill, ink] = shirt ? SHIRT[shirt] : seed ? faceColors(seed, isDark) : [c.raised, c.text];
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[styles.box, { width: size, height: size, borderRadius: size / 2, backgroundColor: url ? c.raised : fill }, ring ? { borderWidth: 2, borderColor: ring } : null]}>
      {url ? (
        <Image source={{ uri: url, cacheKey: cacheKey ?? undefined }} contentFit="cover" contentPosition="top" transition={120} style={StyleSheet.absoluteFill} />
      ) : (
        number != null ? (
          <Text allowFontScaling={false} style={{ fontFamily: font.numberBold, fontSize: size * 0.56, lineHeight: size * 0.56 * NUM_LINE, color: ink, includeFontPadding: false }}>{number}</Text>
        ) : (
          <Text allowFontScaling={false} style={{ fontFamily: font.display, fontSize: size * 0.38, lineHeight: size * 0.52, color: ink }}>{initialsOf(name)}</Text>
        )
      )}
    </View>
  );
}

export function Avatar({ member, size = 40, ring, shirt }: { member: Member | undefined; size?: number; ring?: string; shirt?: Shirt }) {
  const { avatarUrl } = useLeagueData();
  // in campo, chi non ha una foto porta il suo numero
  return <AvatarView name={member?.name ?? '?'} seed={member?.id} url={avatarUrl(member)} cacheKey={member?.avatar_path} size={size} ring={ring} shirt={shirt} number={shirt ? member?.shirt_number : undefined} />;
}

/** Facce sovrapposte, con il conto di chi non ci sta. */
export function AvatarStack({ members, max = 7, size = 32, ground }: { members: (Member | undefined)[]; max?: number; size?: number; ground?: string }) {
  const { c } = useTheme();
  const shown = members.slice(0, members.length > max ? max - 1 : max);
  const rest = members.length - shown.length;
  const edge = ground ?? c.surface; // il bordo prende il colore di cio' che sta sotto
  return (
    <View style={{ flexDirection: 'row' }}>
      {shown.map((m, i) => (
        <View key={m?.id ?? i} style={{ marginLeft: i ? -size * 0.26 : 0, borderRadius: size, borderWidth: 2, borderColor: edge }}>
          <Avatar member={m} size={size} />
        </View>
      ))}
      {rest > 0 && (
        <View style={[styles.box, { marginLeft: -size * 0.26, width: size + 4, height: size + 4, borderRadius: size, backgroundColor: c.raised, borderWidth: 2, borderColor: edge }]}>
          <Text v="tiny" allowFontScaling={false}>+{rest}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ box: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' } });
