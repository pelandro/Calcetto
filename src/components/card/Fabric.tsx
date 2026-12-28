import { memo, useId } from 'react';
import Svg, { ClipPath, Defs, G, Image as SvgImage, LinearGradient, Path, Pattern, Rect, Stop } from 'react-native-svg';
import { CARD_H as H, CARD_W as W, CORNER, NECK_Y } from './geometry';
import type { Kit } from './kits';

const M = W / 2;

function Print({ kit }: { kit: Kit }) {
  const f = kit.alt;
  switch (kit.pattern) {
    case 'plain': return null;
    case 'band': return <Rect y={150} width={W} height={150} fill={f} />;
    case 'hoops': return <G>{[0, 1, 2, 3].map((i) => <Rect key={i} y={57 + i * 114} width={W} height={57} fill={f} />)}</G>;
    case 'stripes': return <G>{[0, 1, 2, 3].map((i) => <Rect key={i} x={23 + i * 78} width={39} height={H} fill={f} />)}</G>;
    case 'checks': return <G>{Array.from({ length: 24 }, (_, i) => <Rect key={i} x={((i % 3) * 2 + (Math.floor(i / 3) % 2)) * 53.4} y={Math.floor(i / 3) * 57} width={53.4} height={57} fill={f} />)}</G>;
    case 'sash': return <Path d={`M0 ${H * 0.94}L${W} ${H * 0.24}V${H * 0.5}L0 ${H * 1.2}Z`} fill={f} />;
    case 'pins': return <G>{Array.from({ length: 11 }, (_, i) => <Rect key={i} x={14 + i * 29} width={2} height={H} fill={f} />)}</G>;
  }
}

/**
 * Il retro di una maglia: tessuto, disegno e colletto. Con una foto il colletto scende sotto il viso,
 * come se la maglia la si indossasse.
 */
export const Fabric = memo(function Fabric({ kit, width, photo, compact }: { kit: Kit; width: number; photo?: string; compact?: boolean }) {
  const id = useId().replace(/\W/g, '');
  const y = compact ? NECK_Y.compact : NECK_Y.full;
  const neck = `M${M - 66} ${y - 30}C${M - 50} ${y + 14} ${M + 50} ${y + 14} ${M + 66} ${y - 30}`;
  return (
    <Svg width={width} height={(width * H) / W} viewBox={`0 0 ${W} ${H}`} style={{ position: 'absolute' }}>
      <Defs>
        <ClipPath id={`${id}c`}><Rect width={W} height={H} rx={CORNER} /></ClipPath>
        <ClipPath id={`${id}p`}><Path d={`M0 0H${W}V${y + 2}L${M + 66} ${y - 30}C${M + 50} ${y + 14} ${M - 50} ${y + 14} ${M - 66} ${y - 30}L0 ${y + 2}Z`} /></ClipPath>
        <Pattern id={`${id}k`} width={6} height={6} patternUnits="userSpaceOnUse"><Path d="M0 0L3 3L6 0" stroke="#000" strokeOpacity={0.09} strokeWidth={1.1} fill="none" /></Pattern>
        <LinearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#000" stopOpacity={0.13} />
          <Stop offset="0.24" stopColor="#000" stopOpacity={0} />
          <Stop offset="0.76" stopColor="#000" stopOpacity={0} />
          <Stop offset="1" stopColor="#000" stopOpacity={0.13} />
        </LinearGradient>
      </Defs>
      <G clipPath={`url(#${id}c)`}>
        <Rect width={W} height={H} fill={kit.base} />
        <Print kit={kit} />
        {!compact && <Rect width={W} height={H} fill={`url(#${id}k)`} />}
        <Rect width={W} height={H} fill={`url(#${id}s)`} />
        {photo ? (
          <>
            <G clipPath={`url(#${id}p)`}>
              <Rect width={W} height={y + 14} fill={kit.neck} />
              <SvgImage href={{ uri: photo }} width={W} height={y + 14} preserveAspectRatio="xMidYMin slice" />
            </G>
            <Path d={neck} fill="none" stroke={kit.trim} strokeWidth={compact ? 13 : 10} strokeLinecap="round" />
          </>
        ) : (
          <>
            <Path d={`M${M - 76} 0C${M - 52} 50 ${M + 52} 50 ${M + 76} 0Z`} fill={kit.trim} />
            <Path d={`M${M - 60} 0C${M - 42} 36 ${M + 42} 36 ${M + 60} 0Z`} fill={kit.neck} />
          </>
        )}
      </G>
    </Svg>
  );
});

/** Scudetto cucito: tiene l'Overall senza rubare la scena al numero o alla foto. */
export const Badge = memo(function Badge({ width, fill, line }: { width: number; fill: string; line: string }) {
  return (
    <Svg width={width} height={width * BADGE_RATIO} viewBox="0 0 100 114" style={{ position: 'absolute' }}>
      <Path d={SHIELD} fill={fill} />
      <Path d={SHIELD} fill="none" stroke={line} strokeWidth={4} transform="translate(5 5.700) scale(0.9)" />
    </Svg>
  );
});
export const BADGE_RATIO = 1.14;
const SHIELD = 'M14 0H86Q100 0 100 14V62C100 90 78 106 50 114C22 106 0 90 0 62V14Q0 0 14 0Z';
