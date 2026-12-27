import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { CARD_NAME, isProvisional, roundOverall, type ActiveCard } from '@/domain/cards';
import { ROLE_NAME } from '@/domain/roles';
import type { Role, Stats } from '@/domain/types';
import { fmtFixed } from '@/lib/format';
import { font } from '@/theme';
import { CardBack, CardFrame, CardPhoto, Shirt } from './CardArt';
import { CARD_H, CARD_W } from './geometry';
import { MATERIALS } from './materials';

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

/** Larghezza media di una lettera del carattere condensato, in em. */
const LETTER = 0.435;

export const PlayerCard = memo(function PlayerCard({ player, stats, card, width, compact, overall }: Props) {
  const k = width / CARD_W;
  const m = MATERIALS[card.kind];
  const value = overall !== undefined ? overall : (stats?.overall ?? null);
  const nameSize = Math.min(compact ? 62 : 54, (CARD_W - 54) / (Math.max(4, player.name.length) * LETTER));
  const photo = !!player.avatarUrl;
  const t = (size: number, color = m.ink, family: string = font.display) =>
    ({ fontFamily: family, fontSize: size * k, lineHeight: size * k * 1.06, color, includeFontPadding: false }) as const;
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
    `carta ${CARD_NAME[card.kind]}`, ...cells.map(([a, b]) => `${a} ${b}`),
  ].filter(Boolean).join(', ');

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width, height: CARD_H * k }}>
      <CardBack kind={card.kind} role={player.role} width={width} />
      {player.avatarUrl ? (
        <CardPhoto uri={player.avatarUrl} width={width} />
      ) : (
        <View style={{ position: 'absolute', left: 122 * k, top: 62 * k, width: 176 * k, alignItems: 'center' }}>
          <Shirt width={176 * k} fill={m.shirt} line={m.shirtInk} />
          <Text allowFontScaling={false} style={[t(player.number === null ? 72 : 118, m.shirtInk), styles.number, { top: (player.number === null ? 62 : 38) * k }]}>
            {player.number ?? player.name.charAt(0).toUpperCase()}
          </Text>
        </View>
      )}
      <CardFrame kind={card.kind} width={width} compact={compact} />

      <View style={{ position: 'absolute', left: 28 * k, top: 28 * k }}>
        <Text allowFontScaling={false} style={[t(compact ? 112 : 100), { letterSpacing: -1 * k }]}>{value === null ? '–' : roundOverall(value)}</Text>
        <Text allowFontScaling={false} style={[t(compact ? 44 : 32), { marginTop: -4 * k }]}>{player.role}</Text>
        {photo && player.number !== null && !compact && (
          <Text allowFontScaling={false} style={[t(24, m.inkDim, font.displayBold), { marginTop: 3 * k }]}>{player.number}</Text>
        )}
      </View>

      {compact ? (
        <View style={{ position: 'absolute', left: 27 * k, right: 20 * k, top: 302 * k, height: 130 * k, justifyContent: 'center' }}>
          <Text allowFontScaling={false} numberOfLines={1} style={t(nameSize)}>{player.name}</Text>
        </View>
      ) : (
        <>
          <View style={{ position: 'absolute', left: 27 * k, right: 20 * k, bottom: (CARD_H - 371) * k }}>
            <Text allowFontScaling={false} numberOfLines={1} style={t(nameSize)}>{player.name}</Text>
            <Text allowFontScaling={false} numberOfLines={1} style={t(15, m.inkDim, font.semibold)}>{card.reason}</Text>
          </View>
          <View style={[styles.cells, { left: 27 * k, right: 27 * k, top: 385 * k }]}>
            {cells.map(([name, v]) => (
              <View key={name}>
                <Text allowFontScaling={false} style={t(29)}>{v}</Text>
                <Text allowFontScaling={false} style={t(11.5, m.inkDim, font.semibold)}>{name}</Text>
              </View>
            ))}
          </View>
        </>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  number: { position: 'absolute', textAlign: 'center' },
  cells: { position: 'absolute', flexDirection: 'row', justifyContent: 'space-between' },
});
