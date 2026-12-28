import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { CARD_NAME, isLevel, isProvisional, roundOverall, type ActiveCard } from '@/domain/cards';
import { ROLE_NAME } from '@/domain/roles';
import type { Role, Stats } from '@/domain/types';
import { fmtFixed } from '@/lib/format';
import { font } from '@/theme';
import { NUM_LINE } from '@/ui/Num';
import { Badge, BADGE_RATIO, Fabric } from './Fabric';
import { CARD_H, CARD_W } from './geometry';
import { kitFor } from './kits';

export interface CardPlayer {
  name: string;
  role: Role;
  number: number | null;
  avatarPath: string | null;
  avatarUrl: string | undefined;
}

interface Props {
  player: CardPlayer;
  stats: Stats | undefined;
  card: ActiveCard;
  width: number;
  /** Versione ridotta per elenchi: senza riga delle statistiche. */
  compact?: boolean;
  /** Overall mostrato, quando e' animato dall'esterno. */
  overall?: number | null;
}

/** Larghezza media di una lettera del nome, in em: serve a farci stare anche i nomi lunghi. */
const LETTER = 0.56;
const fit = (name: string, room: number, max: number) => Math.min(max, room / (Math.max(3, name.length) * LETTER));

/** La carta e' la maglia del giocatore: nome e numero sulla schiena, oppure la sua foto che esce dal colletto. */
export const PlayerCard = memo(function PlayerCard({ player, stats, card, width, compact, overall }: Props) {
  const k = width / CARD_W;
  const kit = kitFor(card.kind, player.role);
  const value = overall !== undefined ? overall : (stats?.overall ?? null);
  const photo = !!player.avatarUrl;
  // il disegno della maglia si vede da se': si scrive solo il motivo di una carta speciale
  const why = !compact && !isLevel(card.kind) ? card.reason : '';
  const text = (size: number, color = kit.ink) => ({ fontFamily: font.semibold, fontSize: size * k, lineHeight: size * k * 1.25, color, includeFontPadding: false }) as const;
  /** Cifre centrate su un'altezza precisa della carta. */
  const digits = (size: number, centerY: number, color = kit.ink) =>
    ({ position: 'absolute', left: 0, right: 0, top: (centerY - (size * NUM_LINE) / 2) * k, textAlign: 'center', fontFamily: font.numberBold, fontSize: size * k, lineHeight: size * NUM_LINE * k, color, includeFontPadding: false }) as const;

  const cells: [string, string][] = [
    ['Media', stats?.avg_rating ? fmtFixed(stats.avg_rating, stats.avg_rating === 10 ? 1 : 2) : '–'],
    ['Gol', String(stats?.goals ?? 0)],
    ['Assist', String(stats?.assists ?? 0)],
    ['Presenze', String(stats?.played ?? 0)],
    ['MVP', String(stats?.mvps ?? 0)],
  ];
  const label = [
    player.name, ROLE_NAME[player.role], player.number !== null ? `numero ${player.number}` : '',
    value !== null ? `Overall ${roundOverall(value)}${isProvisional(stats) ? ' provvisorio' : ''}` : 'senza Overall',
    `carta ${CARD_NAME[card.kind]}`, card.reason !== CARD_NAME[card.kind] ? card.reason : '', ...cells.map(([a, b]) => `${a} ${b}`),
  ].filter(Boolean).join(', ');

  const badge = (w: number) => (
    <View style={{ width: w * k, height: w * BADGE_RATIO * k }}>
      <Badge width={w * k} fill={kit.badge} line={kit.badgeInk} />
      <Text allowFontScaling={false} style={digits(w * (compact ? 0.68 : 0.58), w * (compact ? 0.52 : 0.44), kit.badgeInk)}>{value === null ? '–' : roundOverall(value)}</Text>
      {!compact && <Text allowFontScaling={false} style={[text(w * 0.17, kit.badgeInk), styles.role, { top: w * 0.72 * k }]}>{player.role}</Text>}
    </View>
  );

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width, height: CARD_H * k }}>
      <Fabric kit={kit} width={width} photo={player.avatarUrl} compact={compact} />

      {!photo && (
        <Text allowFontScaling={false} numberOfLines={1} style={digits(player.number === null ? 170 : compact ? 214 : 252, compact ? 196 : why ? 218 : 208)}>
          {player.number ?? player.name.charAt(0).toUpperCase()}
        </Text>
      )}

      {compact && photo ? (
        <View style={[styles.bar, { left: 20 * k, right: 14 * k, bottom: 20 * k, gap: 14 * k }]}>
          {badge(78)}
          <Text allowFontScaling={false} numberOfLines={1} style={[text(fit(player.name, 194, 46)), { flex: 1 }]}>{player.name}</Text>
        </View>
      ) : (
        <View style={[styles.name, { left: 20 * k, right: 20 * k, top: (compact ? 46 : photo ? 280 : 46) * k }]}>
          <Text allowFontScaling={false} numberOfLines={1} style={text(fit(player.name, 280, compact ? 46 : 32))}>{player.name}</Text>
          {!!why && <Text allowFontScaling={false} numberOfLines={1} style={text(14.5)}>{why}</Text>}
        </View>
      )}

      {compact && !photo && <View style={{ position: 'absolute', left: ((CARD_W - 94) / 2) * k, bottom: 22 * k }}>{badge(94)}</View>}

      {!compact && (
        <View style={[styles.bar, { left: 22 * k, right: 16 * k, bottom: 22 * k, gap: 18 * k }]}>
          {badge(76)}
          <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 * k }}>
            {/* con la foto il numero di maglia non e' piu' sulla schiena: si aggiunge qui */}
            {(photo && player.number !== null ? [...cells, ['Maglia', String(player.number)]] : cells).map(([name, v]) => (
              <View key={name} style={{ width: '33.3%' }}>
                <Text allowFontScaling={false} style={{ fontFamily: font.number, fontSize: 27 * k, lineHeight: 27 * NUM_LINE * k, marginVertical: -8.5 * k, color: kit.ink, includeFontPadding: false }}>{v}</Text>
                <Text allowFontScaling={false} style={text(12)}>{name}</Text>
              </View>
            ))}
          </View>
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  name: { position: 'absolute', alignItems: 'center' },
  bar: { position: 'absolute', flexDirection: 'row', alignItems: 'center' },
  role: { position: 'absolute', left: 0, right: 0, textAlign: 'center' },
});
