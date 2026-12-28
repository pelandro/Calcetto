import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { LiveCard } from '@/components/card/LiveCard';
import { PlayerCard } from '@/components/card/PlayerCard';
import { useShareImage } from '@/components/card/ShareCard';
import { CARD_NAME, CARD_RULE, LEVELS, type ActiveCard, type CardKind } from '@/domain/cards';
import { useCardPhoto } from '@/lib/use-card-photo';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague, useSession } from '@/state/session';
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
  const { profile } = useSession();
  const { width, height } = useWindowDimensions();
  const [guide, setGuide] = useState(false);
  const m = member(id);
  const card: ActiveCard = cardOf(id);
  const props = m && { player: playerOf(m), stats: career.get(id), card };
  const image = useShareImage(props && <View style={{ marginBottom: 26 }}><PlayerCard {...props} width={222} /></View>, [league.name, season?.name].filter(Boolean).join(', '));
  const photo = useCardPhoto(profile?.id ?? '');
  if (!m || !props) return <Screen><Skeleton height={420} /></Screen>;
  return (
    <Screen contentStyle={{ gap: 26 }}>
      <Stack.Screen options={{ title: CARD_NAME[card.kind] }} />
      <View style={{ alignItems: 'center', gap: 20 }}>
        <LiveCard {...props} width={Math.min(width - 60, (height - 300) * 0.7, 340)} />
        <Text center tone="dim">{CARD_RULE[card.kind]}</Text>
      </View>
      <Button testID="share-card" icon="share" title="Condividi la carta" busy={image.busy} onPress={image.share} />
      {id === me.id && <Button testID="card-photo" kind="secondary" icon="edit" title={m.avatar_path ? 'Cambia immagine' : 'Metti la tua immagine'} busy={photo.busy} onPress={photo.change} />}
      {guide ? (
        <Section title="Le altre carte">
          <Text tone="dim">Il disegno della maglia cresce con l&apos;Overall. Le ultime quattro si vincono e durano finché regge il motivo.</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 16 }}>
            {ALL.map((kind) => (
              <View key={kind} style={{ width: 150, gap: 8 }}>
                <PlayerCard compact {...props} card={{ kind, reason: '' }} width={150} />
                <Text v="label">{CARD_NAME[kind]}</Text>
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
