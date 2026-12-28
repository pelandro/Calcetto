import { memo, useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { ClipPath, Defs, G, Image as SvgImage, LinearGradient, Path, Pattern, Rect, Stop } from 'react-native-svg';
import { Foliage, LEAVES_RATIO } from '../club/Foliage';
import { CARD_H as H, CARD_W as W, CORNER, CUT, PENNANT } from './geometry';
import type { Kit } from './kits';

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

/** Larghezza delle foglie, da dove partono, e quanta parte resta sotto il bordo della carta, a ogni gradino. */
const GROWN = [null, { w: 210, x: 150, sunk: 0.3 }, { w: 290, x: 84, sunk: 0.42 }, { w: 370, x: -6, sunk: 0.48 }] as const;

/** Le foglie d'oro sull'orlo, come sulla maglia: solo dietro ai dati, tenui, cosi' nomi e numeri si leggono. */
function Leafage({ kit, width, compact }: { kit: Kit; width: number; compact?: boolean }) {
  const grown = kit.leaves && GROWN[kit.leaves.step];
  if (!grown) return null;
  const k = width / W;
  const top = (compact ? CUT.compact : CUT.full)[0] + 5;
  return (
    <View style={{ position: 'absolute', overflow: 'hidden', left: 0, right: 0, top: top * k, bottom: 0, opacity: kit.leaves!.opacity }}>
      <Foliage width={grown.w * k} style={{ position: 'absolute', left: grown.x * k, bottom: -grown.w * LEAVES_RATIO * grown.sunk * k }} />
    </View>
  );
}

/**
 * Il fondo della carta: il tessuto della maglia, l'immagine di chi gioca nella parte alta, la fascia dei dati sotto.
 * L'immagine e' quadrata e si vede intera: una faccia, uno stemma, il cane. Se ha lo sfondo trasparente dietro resta la maglia.
 */
export const Fabric = memo(function Fabric({ kit, width, photo, compact }: { kit: Kit; width: number; photo?: string; compact?: boolean }) {
  const id = useId().replace(/\W/g, '');
  const [l, r] = compact ? CUT.compact : CUT.full;
  const panel = `M0 ${l}L${W} ${r}V${H}H0Z`;
  const { x, w, h, tip } = PENNANT;
  const pennant = `M${x} 0H${x + w}V${h}L${x + w / 2} ${h + tip}L${x} ${h}Z`;
  return (
    <View style={[StyleSheet.absoluteFill, { borderRadius: (CORNER * width) / W, overflow: 'hidden' }]}>
      <Svg width={width} height={(width * H) / W} viewBox={`0 0 ${W} ${H}`} style={StyleSheet.absoluteFill}>
        <Defs>
          <ClipPath id={`${id}c`}><Rect width={W} height={H} rx={CORNER} /></ClipPath>
          <ClipPath id={`${id}p`}><Path d={panel} /></ClipPath>
          <Pattern id={`${id}k`} width={6} height={6} patternUnits="userSpaceOnUse"><Path d="M0 0L3 3L6 0" stroke="#000" strokeOpacity={kit.leaves ? 0.05 : 0.09} strokeWidth={1.1} fill="none" /></Pattern>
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
          {photo && (
            <>
              <SvgImage href={{ uri: photo }} width={W} height={l} preserveAspectRatio="xMidYMin slice" />
              <G clipPath={`url(#${id}p)`}>
                <Rect width={W} height={H} fill={kit.base} />
                <Print kit={kit} />
                {!compact && <Rect width={W} height={H} fill={`url(#${id}k)`} />}
              </G>
            </>
          )}
          <Path d={panel} fill={`url(#${id}s)`} />
          <Path d={`M-4 ${l}L${W + 4} ${r}`} stroke={kit.trim} strokeWidth={compact ? 9 : 7} />
          <Path d={pennant} fill={kit.badge} />
          <Path d={`M${x + 7} -4V${h - 4}L${x + w / 2} ${h + tip - 9}L${x + w - 7} ${h - 4}V-4`} fill="none" stroke={kit.badgeInk} strokeOpacity={0.22} strokeWidth={2.5} />
          {/* bianca su bianco o nera su nero, la maglia ha bisogno di un orlo */}
          {kit.leaves && <Rect x={0.75} y={0.75} width={W - 1.5} height={H - 1.5} rx={CORNER} fill="none" stroke={kit.trim} strokeOpacity={0.4} strokeWidth={1.5} />}
        </G>
      </Svg>
      <Leafage kit={kit} width={width} compact={compact} />
    </View>
  );
});
