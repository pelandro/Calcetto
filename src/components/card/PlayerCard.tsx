import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { cardName, isLevel, isProvisional, type ActiveCard } from '@/domain/cards';
import { FOOT_LABEL, tagOf } from '@/domain/person';
import { ROLE_NAME } from '@/domain/roles';
import type { CardStyle, Foot, Role, Stats } from '@/domain/types';
import { overallOf, shownOverall } from '@/domain/xp';
import { fmtFixed } from '@/lib/format';
import { font } from '@/theme';
import { Icon, type IconName } from '@/ui/icons';
import { NUM_LINE } from '@/ui/Num';
import { Fabric } from './Fabric';
import { CARD_H, CARD_W, PENNANT } from './geometry';
import { kitFor } from './kits';

export interface CardPlayer {
  name: string;
  role: Role;
  tag: string | null;
  age: number | null;
  foot: Foot | null;
  /** Un'immagine qualsiasi, scelta da chi gioca. */
  avatarUrl: string | undefined;
  style?: CardStyle;
  /** Numero di maglia. */
  number?: number | null;
}

interface Props {
  player: CardPlayer;
  stats: Stats | undefined;
  card: ActiveCard;
  width: number;
  /** Versione ridotta per elenchi: senza la riga dei dettagli. */
  compact?: boolean;
  /** Overall mostrato, quando e' animato dall'esterno. */
  overall?: number;
}

/** Larghezza media di una lettera, in em: serve a farci stare anche i nomi lunghi. */
const LETTER = 0.56;
const fit = (text: string, room: number, max: number, letter = LETTER) => Math.min(max, room / (Math.max(3, text.length) * letter));

/**
 * La carta: in alto l'immagine che vuoi tu, con l'Overall sul gagliardetto; sotto il nome, gol, assist e MVP in grande
 * e una riga su chi sei. Il disegno e i colori sono quelli della maglia conquistata.
 */
export const PlayerCard = memo(function PlayerCard({ player, stats, card, width, compact, overall }: Props) {
  const k = width / CARD_W;
  const kit = kitFor(card.kind, player.role, player.style);
  const value = overall ?? overallOf(stats);
  // il disegno della maglia si vede da se': si scrive solo il motivo di una carta speciale
  const why = !compact && !isLevel(card.kind) ? card.reason : '';
  const tag = tagOf(player.name, player.tag);
  const number = player.number ?? null;
  const text = (size: number, color = kit.ink) => ({ fontFamily: font.semibold, fontSize: size * k, lineHeight: size * k * 1.25, color, includeFontPadding: false }) as const;
  /** Una cifra senza l'aria che il carattere lascia sopra e sotto: occupa quanto si vede. */
  const digits = (size: number, color = kit.ink, bold = false) =>
    ({ fontFamily: bold ? font.numberBold : font.number, fontSize: size * k, lineHeight: size * NUM_LINE * k, marginVertical: -((NUM_LINE - 0.8) / 2) * size * k, color, includeFontPadding: false }) as const;

  const main: [string, number, IconName][] = [['Gol', stats?.goals ?? 0, 'ball'], ['Assist', stats?.assists ?? 0, 'boot'], ['MVP', stats?.mvps ?? 0, 'crown']];
  // solo quello che c'e': chi non scrive l'eta' non si ritrova un buco
  const details = ([
    ['Età', player.age], ['Piede', player.foot && FOOT_LABEL[player.foot]],
    ['Presenze', stats?.played ?? 0], ['Media', stats?.avg_rating ? fmtFixed(stats.avg_rating, 1) : '–'],
  ] as [string, string | number | null][]).filter(([, v]) => v !== null);

  const label = [
    player.name, ROLE_NAME[player.role], number === null ? '' : `maglia ${number}`,
    `Overall ${shownOverall(value)}${isProvisional(stats) ? ' provvisorio' : ''}`,
    `carta ${cardName(card.kind, player.style)}`, isLevel(card.kind) ? '' : card.reason,
    ...main.map(([a, b]) => `${a} ${b}`), ...details.map(([a, b]) => `${a} ${b}`),
  ].filter(Boolean).join(', ');

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width, height: CARD_H * k }}>
      <Fabric kit={kit} width={width} photo={player.avatarUrl} compact={compact} />

      {/* senza immagine si vede la maglia da dietro: il nome e, sotto, il numero */}
      {!player.avatarUrl && (
        <View style={[styles.center, { left: (PENNANT.x + PENNANT.w) * k, right: 0, top: 0, height: (compact ? 300 : 256) * k, gap: 18 * k }]}>
          <Text allowFontScaling={false} numberOfLines={1} style={digits(number === null ? fit(tag, 172, 92, 0.68) : fit(tag, 172, 48, 0.68), kit.ink, true)}>{tag}</Text>
          {number !== null && <Text allowFontScaling={false} style={digits(compact ? 170 : 140, kit.ink, true)}>{number}</Text>}
        </View>
      )}

      <View style={[styles.center, { left: PENNANT.x * k, width: PENNANT.w * k, top: 0, height: (PENNANT.h + 6) * k, gap: 9 * k }]}>
        <Text allowFontScaling={false} style={digits(78, kit.badgeInk, true)}>{shownOverall(value)}</Text>
        <Text allowFontScaling={false} style={text(compact ? 31 : 25, kit.badgeInk)}>{player.role}</Text>
        {!compact && !!player.avatarUrl && <Text allowFontScaling={false} style={[text(16, kit.badgeInk), { marginTop: -8 * k, opacity: 0.72 }]}>{tag}</Text>}
      </View>

      {number !== null && !!player.avatarUrl && (
        <View style={[styles.center, { right: 14 * k, top: 14 * k, minWidth: 62 * k, height: 62 * k, borderRadius: 31 * k, paddingHorizontal: 8 * k, backgroundColor: kit.badge }]}>
          <Text allowFontScaling={false} style={digits(compact ? 46 : 40, kit.badgeInk, true)}>{number}</Text>
        </View>
      )}

      <View style={[styles.panel, { left: 20 * k, right: 20 * k, top: (compact ? 332 : 286) * k, bottom: (compact ? 20 : 17) * k }]}>
        <View>
          <Text allowFontScaling={false} numberOfLines={1} style={text(fit(player.name, 280, compact ? 46 : 36))}>{player.name}</Text>
          {!!why && <Text allowFontScaling={false} numberOfLines={1} style={text(14.5)}>{why}</Text>}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingRight: (compact ? 10 : 0) * k }}>
          {main.map(([name, v, icon]) => (
            <View key={name} style={{ flexDirection: 'row', alignItems: 'center', gap: 7 * k }}>
              {compact ? (
                <><Icon name={icon} size={25 * k} color={kit.ink} /><Text allowFontScaling={false} style={digits(34)}>{v}</Text></>
              ) : (
                <><Text allowFontScaling={false} style={digits(v > 99 ? 34 : 42, kit.ink, true)}>{v}</Text><Text allowFontScaling={false} style={text(15)}>{name}</Text></>
              )}
            </View>
          ))}
        </View>
        {!compact && (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            {details.map(([name, v]) => (
              <View key={name} style={{ gap: 3 * k }}>
                <Text allowFontScaling={false} style={text(15.5)}>{v}</Text>
                <Text allowFontScaling={false} style={[text(11), { opacity: 0.86, marginTop: -3 * k }]}>{name}</Text>
              </View>
            ))}
          </View>
        )}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  center: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  panel: { position: 'absolute', justifyContent: 'space-between' },
});
