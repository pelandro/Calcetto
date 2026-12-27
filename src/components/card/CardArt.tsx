import { memo, useId } from 'react';
import Svg, { Circle, ClipPath, Defs, G, Image as SvgImage, Line, LinearGradient, Mask, Path, Pattern, Polygon, Rect, Stop } from 'react-native-svg';
import type { CardKind } from '@/domain/cards';
import type { Role } from '@/domain/types';
import { CARD_H as H, CARD_W as W, CHALK_INSET, CORNER, grains, lunettaPath } from './geometry';
import { MATERIALS } from './materials';

const SHAPE = lunettaPath(W, H, CORNER);
const CHALK = lunettaPath(W, H, CORNER, CHALK_INSET);

/** Area di porta del calcetto: due quarti di cerchio uniti da un tratto dritto. */
const area = (y: number, dir: 1 | -1, r = 104, flat = 44) =>
  `M${W / 2 - flat / 2 - r} ${y} A${r} ${r} 0 0 ${dir === 1 ? 0 : 1} ${W / 2 - flat / 2} ${y + dir * r} H${W / 2 + flat / 2} A${r} ${r} 0 0 ${dir === 1 ? 0 : 1} ${W / 2 + flat / 2 + r} ${y}`;

/** Le linee del campo nella zona in cui giochi. */
function Zone({ role, color, net }: { role: Role; color: string; net: string }) {
  const s = { stroke: color, strokeWidth: 2.5, fill: 'none' } as const;
  const midY = 176;
  switch (role) {
    case 'POR': // davanti alla porta: la rete alle spalle
      return (
        <G>
          <Rect x={92} y={52} width={214} height={252} fill={`url(#${net})`} />
          <Path d={`M92 304 V52 H306`} {...s} strokeWidth={5} />
        </G>
      );
    case 'DIF': // a guardia della propria area
      return (
        <G>
          <Path d={area(300, -1, 118, 40)} {...s} />
          <Path d={area(300, -1, 70, 40)} {...s} strokeDasharray="7 7" />
          <Circle cx={W / 2} cy={182} r={4} fill={color} />
        </G>
      );
    case 'CEN':
      return (
        <G>
          <Line x1={CHALK_INSET} x2={W - CHALK_INSET} y1={midY} y2={midY} {...s} />
          <Circle cx={200} cy={midY} r={96} {...s} />
          <Circle cx={200} cy={midY} r={5} fill={color} />
        </G>
      );
    case 'ATT': // l'area avversaria, col dischetto
      return (
        <G>
          <Path d={area(CHALK_INSET, 1, 150, 40)} {...s} />
          <Circle cx={W / 2} cy={164} r={4.5} fill={color} />
          <Circle cx={W / 2} cy={250} r={4.5} fill={color} />
          <Rect x={W / 2 - 42} y={CHALK_INSET} width={84} height={20} {...s} />
        </G>
      );
    case 'JOL': // tutto il campo
      return (
        <G>
          <Path d={area(CHALK_INSET, 1, 74, 30)} {...s} />
          <Line x1={CHALK_INSET} x2={W - CHALK_INSET} y1={midY} y2={midY} {...s} />
          <Circle cx={W / 2} cy={midY} r={44} {...s} />
          <Path d={area(304, -1, 74, 30)} {...s} />
        </G>
      );
  }
}

function Texture({ kind, color, id }: { kind: CardKind; color: string; id: string }) {
  switch (kind) {
    case 'lavagna':
      return (
        <G stroke={color} strokeWidth={2.5} fill="none" opacity={0.22} strokeLinecap="round">
          <Path d="M36 250 C80 214 90 262 128 226" strokeDasharray="8 8" />
          <Path d="M121 225l9-2 1 10" />
          <Circle cx={34} cy={274} r={9} />
          <Path d="M262 398l14 14M276 398l-14 14M214 58l14 14M228 58l-14 14" />
          <Path d="M60 420 q60 -20 120 2 t120 -6" strokeWidth={16} opacity={0.18} />
        </G>
      );
    case 'cemento':
      return (
        <G>
          <Speckles color={color} n={120} seed={11} />
          <Path d="M-4 332 L46 318 L70 336 L128 322 L150 344 L214 330 M70 336 L78 372 L64 404 M250 -4 L240 40 L258 72" stroke={color} strokeWidth={1.6} fill="none" opacity={0.45} />
        </G>
      );
    case 'terra':
      return (
        <G>
          {Array.from({ length: 23 }, (_, i) => (
            <Path key={i} d={`M0 ${i * 21} q40 -7 80 0 t80 0 t80 0 t80 0`} stroke={color} strokeWidth={1.4} fill="none" opacity={0.2} />
          ))}
          <Speckles color={color} n={70} seed={29} />
        </G>
      );
    case 'sintetico':
      return <Rect width={W} height={H} fill={`url(#${id}p)`} opacity={0.5} />;
    case 'erba':
      return (
        <G>
          {Array.from({ length: 6 }, (_, i) => (
            <Rect key={i} x={0} y={i * 76} width={W} height={38} fill={color} opacity={0.2} />
          ))}
          <Rect width={W} height={H} fill={`url(#${id}p)`} opacity={0.22} />
        </G>
      );
    case 'stadio':
      return (
        <G>
          <Polygon points="0,0 34,0 250,300 60,300" fill={`url(#${id}beam)`} />
          <Polygon points="320,0 286,0 70,300 260,300" fill={`url(#${id}beam)`} />
          <Speckles color={color} n={60} seed={5} maxY={150} />
        </G>
      );
    case 'mvp':
      return <Rect width={W} height={H} fill={`url(#${id}p)`} opacity={0.6} />;
    case 'traguardo':
      return (
        <G stroke="#FFFFFF" fill="none" opacity={0.2} strokeWidth={15}>
          {[70, 122, 174, 226, 278].map((r) => <Circle key={r} cx={200} cy={150} r={r} />)}
        </G>
      );
    case 'capolista':
      return (
        <G opacity={0.13}>
          <Polygon points="0,214 320,54 320,126 0,286" fill={color} />
          <Polygon points="0,304 320,144 320,162 0,322" fill={color} />
        </G>
      );
    case 'stagione':
      return (
        <G opacity={0.17}>
          {Array.from({ length: 24 }, (_, i) => {
            const a = (i * Math.PI) / 12;
            const b = a + Math.PI / 24;
            const p = (t: number) => `${200 + 520 * Math.cos(t)},${160 + 520 * Math.sin(t)}`;
            return <Polygon key={i} points={`200,160 ${p(a)} ${p(b)}`} fill={color} />;
          })}
        </G>
      );
  }
}

const Speckles = ({ color, n, seed, maxY }: { color: string; n: number; seed: number; maxY?: number }) => (
  <G>{grains(n, seed, W, maxY ?? H).map((g, i) => <Circle key={i} cx={g.x} cy={g.y} r={g.r} fill={color} opacity={g.o} />)}</G>
);

/** Fondo della carta: materiale, trama e linee del ruolo. */
export const CardBack = memo(function CardBack({ kind, role, width }: { kind: CardKind; role: Role; width: number }) {
  const id = useId().replace(/\W/g, '');
  const m = MATERIALS[kind];
  return (
    <Svg width={width} height={(width * H) / W} viewBox={`0 0 ${W} ${H}`} style={{ position: 'absolute' }}>
      <Defs>
        <LinearGradient id={`${id}bg`} x1="0" y1="0" x2="0.25" y2="1">
          <Stop offset="0" stopColor={m.top} />
          <Stop offset="1" stopColor={m.bottom} />
        </LinearGradient>
        <LinearGradient id={`${id}beam`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={m.ink} stopOpacity={0.42} />
          <Stop offset="1" stopColor={m.ink} stopOpacity={0} />
        </LinearGradient>
        <ClipPath id={`${id}clip`}><Path d={SHAPE} /></ClipPath>
        <Pattern id={`${id}net`} width={15} height={15} patternUnits="userSpaceOnUse">
          <Path d="M0 0L15 15M15 0L0 15" stroke={m.chalk} strokeWidth={1.1} opacity={0.75} />
        </Pattern>
        <Pattern id={`${id}p`} width={9} height={9} patternUnits="userSpaceOnUse">
          {kind === 'mvp' ? (
            <G><Circle cx={2.2} cy={2.2} r={1.5} fill={m.grain} /><Circle cx={6.700} cy={6.700} r={1.5} fill={m.grain} /></G>
          ) : (
            <Path d="M2 1l1 3.500M6.500 5l-1 3.500" stroke={m.grain} strokeWidth={1.1} />
          )}
        </Pattern>
      </Defs>
      <G clipPath={`url(#${id}clip)`}>
        <Rect width={W} height={H} fill={`url(#${id}bg)`} />
        <Texture kind={kind} color={m.grain} id={id} />
        <G opacity={kind === 'capolista' || kind === 'mvp' ? 0.4 : 0.5}><Zone role={role} color={m.chalk} net={`${id}net`} /></G>
      </G>
    </Svg>
  );
});

/** Foto ritagliata dentro la linea di gesso, che svanisce verso l'Overall e verso il nome. */
export const CardPhoto = memo(function CardPhoto({ uri, width }: { uri: string; width: number }) {
  const id = useId().replace(/\W/g, '');
  return (
    <Svg width={width} height={(width * H) / W} viewBox={`0 0 ${W} ${H}`} style={{ position: 'absolute' }}>
      <Defs>
        <LinearGradient id={`${id}x`} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#000" />
          <Stop offset="0.1" stopColor="#000" />
          <Stop offset="0.46" stopColor="#fff" />
        </LinearGradient>
        <LinearGradient id={`${id}y`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#000" stopOpacity={0} />
          <Stop offset="0.62" stopColor="#000" stopOpacity={0} />
          <Stop offset="0.96" stopColor="#000" stopOpacity={1} />
        </LinearGradient>
        <Mask id={`${id}m`} x={0} y={0} width={W} height={H} maskUnits="userSpaceOnUse">
          <Rect x={80} y={0} width={W - 80} height={312} fill={`url(#${id}x)`} />
          <Rect x={80} y={0} width={W - 80} height={312} fill={`url(#${id}y)`} />
        </Mask>
        <ClipPath id={`${id}c`}><Path d={CHALK} /></ClipPath>
      </Defs>
      <G clipPath={`url(#${id}c)`}>
        <G mask={`url(#${id}m)`}>
          <SvgImage href={{ uri }} x={80} y={CHALK_INSET} width={W - 80 - CHALK_INSET} height={298} preserveAspectRatio="xMidYMin slice" />
        </G>
      </G>
    </Svg>
  );
});

/** Linea di gesso con le lunette, sopra a tutto il resto. */
export const CardFrame = memo(function CardFrame({ kind, width, compact }: { kind: CardKind; width: number; compact?: boolean }) {
  const m = MATERIALS[kind];
  return (
    <Svg width={width} height={(width * H) / W} viewBox={`0 0 ${W} ${H}`} style={{ position: 'absolute' }}>
      <Path d={CHALK} fill="none" stroke={m.chalk} strokeWidth={compact ? 3 : 2} strokeDasharray={kind === 'lavagna' ? '9 7' : undefined} opacity={0.85} />
      {!compact && <Line x1={27} x2={W - 27} y1={377} y2={377} stroke={m.chalk} strokeWidth={1.5} opacity={0.55} />}
    </Svg>
  );
});

/** Maglia vista da dietro: prende il posto della foto che manca. */
export const Shirt = memo(function Shirt({ width, fill, line }: { width: number; fill: string; line: string }) {
  return (
    <Svg width={width} height={width * 1.12} viewBox="0 0 200 224">
      <Path d="M70 10 Q100 28 130 10 L166 24 Q180 31 185 47 L199 94 L166 106 L160 86 L161 214 Q100 226 39 214 L40 86 L34 106 L1 94 L15 47 Q20 31 34 24 Z" fill={fill} />
      <Path d="M70 10 Q100 28 130 10" fill="none" stroke={line} strokeWidth={4} opacity={0.75} />
      <Path d="M5 80L38 92M195 80L162 92" stroke={line} strokeWidth={4} opacity={0.75} />
    </Svg>
  );
});
