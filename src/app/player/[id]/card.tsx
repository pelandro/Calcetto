import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { LiveCard } from '@/components/card/LiveCard';
import { PlayerCard } from '@/components/card/PlayerCard';
import { useShareImage } from '@/components/card/ShareCard';
import { cardName, CARD_RULE, LEVELS, type ActiveCard, type CardKind } from '@/domain/cards';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { Button } from '@/ui/Button';
import { Skeleton } from '@/ui/feedback';
import { Section } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

const ALL: CardKind[] = ['prova', ...[...LEVELS].reverse().map((s) => s.kind), 'mvp', 'traguardo', 'capolista', 'stagione'];

/** La carta a grandezza naturale, da inclinare, condividere e confrontare con le altre dieci. */
export default function CardScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { league, me } = useCurrentLeague();
  const { member, career, cardOf, playerOf, season } = useLeagueData();
  const { width, height } = useWindowDimensions();
  const [guide, setGuide] = useState(false);
  const m = member(id);
  const card: ActiveCard = cardOf(id);
  const props = m && { player: playerOf(m), stats: career.get(id), card };
  const image = useShareImage(props && <PlayerCard {...props} width={236} />, { caption: [league.name, season?.name].filter(Boolean).join(', '), title: 'Condividi la carta' });
  if (!m || !props) return <Screen><Skeleton height={420} /></Screen>;
  return (
    <Screen contentStyle={{ gap: 26 }}>
      <Stack.Screen options={{ title: cardName(card.kind, m.card_style) }} />
      <View style={{ alignItems: 'center', gap: 20 }}>
        <LiveCard {...props} width={Math.min(width - 60, (height - 300) * 0.7, 340)} />
        <Text center tone="dim">{CARD_RULE[card.kind]}</Text>
      </View>
      <Button testID="share-card" icon="share" title="Condividi la carta" busy={image.busy} onPress={image.share} />
      {id === me.id && <Button testID="edit-card" kind="secondary" icon="edit" title="Modifica la carta" onPress={() => router.push('/settings/profile')} />}
      {guide ? (
        <Section title="Le altre carte">
          <Text tone="dim">{m.card_style === 'club' ? 'Le foglie d\'oro crescono con l\'Overall, e i portieri hanno la maglia nera.' : 'Il disegno della maglia cresce con l\'Overall.'} Le ultime si prendono sul campo e durano finché regge il motivo.</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 16 }}>
            {ALL.map((kind) => (
              <View key={kind} style={{ width: 150, gap: 8 }}>
                <PlayerCard compact {...props} card={{ kind, reason: '' }} width={150} />
                <Text v="label">{cardName(kind, m.card_style)}</Text>
                <Text v="small" tone="dim">{CARD_RULE[kind]}</Text>
              </View>
            ))}
          </ScrollView>
        </Section>
      ) : (
        <Button testID="card-guide" kind="plain" title="Come si ottengono le carte" onPress={() => setGuide(true)} />
      )}
      {image.frame}
    </Screen>
  );
}
