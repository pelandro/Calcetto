import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { CLUB_TONES } from '@/components/club/ClubBackdrop';
import { ClubBanner } from '@/components/club/ClubBanner';
import { awardList } from '@/domain/cards';
import { api, useAction } from '@/data/actions';
import { count, fmtFull, fmtShort, joinNames } from '@/lib/format';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { useTheme } from '@/theme';
import { Button } from '@/ui/Button';
import { confirm } from '@/ui/dialog';
import { Field } from '@/ui/Field';
import { useToast } from '@/ui/feedback';
import { IconBadge } from '@/ui/IconBadge';
import { Group, Row, Section } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

/** "2026/27" -> "2027/28"; altrimenti si lascia scrivere. */
const following = (name: string) => {
  const m = /^(\d{4})\/(\d{2})$/.exec(name);
  return m ? `${Number(m[1]) + 1}/${String((Number(m[2]) + 1) % 100).padStart(2, '0')}` : '';
};

export default function Seasons() {
  const { league, canGovern } = useCurrentLeague();
  const { c } = useTheme();
  const { seasons, season, matches, archive, name: nameOf } = useLeagueData();
  const toast = useToast();
  const [typedName, setName] = useState<string | null>(null);
  const [typedNext, setNext] = useState<string | null>(null);
  const name = typedName ?? season?.name ?? '';
  const next = typedNext ?? following(season?.name ?? '');
  const opts = (message: string) => ({ leagueId: league.id, onSuccess: () => toast(message), onError: (e: Error) => toast(e.message, 'error') });
  const rename = useAction(() => api.renameSeason(season!.id, name), opts('Stagione rinominata'));
  const close = useAction(() => api.closeSeason(season!.id, next), {
    ...opts(''),
    onSuccess: () => { const id = season!.id; toast('Stagione archiviata'); router.replace(`/season/${id}`); },
  });
  const played = (id: string) => count(matches.filter((m) => m.season_id === id && m.score_a !== null && m.status !== 'cancelled').length, 'partita', 'partite');
  const archived = seasons.filter((s) => s.status === 'archived');
  const bestOf = (id: string) => {
    const awards = archive.find((a) => a.season.id === id)?.awards;
    const best = awards && awardList(awards).find((a) => a.kind === 'best_player');
    return best ? `, miglior giocatore ${joinNames(best.who.map(nameOf))}` : '';
  };

  return (
    <Screen refresh>
      {season && (
        <View style={{ gap: 12 }}>
          <ClubBanner tone="maroon">
            <View>
              <Text v="title" style={{ color: CLUB_TONES.maroon.loud }}>{season.name}</Text>
              <Text style={{ color: CLUB_TONES.maroon.ink }}>In corso dal {fmtFull(season.started_at)}, {played(season.id)}.</Text>
            </View>
          </ClubBanner>
          {canGovern && (
            <>
              <Field label="Nome" testID="season-name" value={name} onChangeText={setName} maxLength={30} />
              {name.trim() !== season.name && <Button kind="secondary" title="Rinomina" busy={rename.busy} disabled={!name.trim()} onPress={() => rename.run()} />}
            </>
          )}
        </View>
      )}
      <Section title="Archivio">
        {archived.length ? (
          <Group>{archived.map((s) => <Row key={s.id} testID={`season-${s.name}`} title={s.name} left={<IconBadge name="trophy" fill={c.highlight} ink={c.onHighlight} />} subtitle={`${fmtShort(s.started_at)} - ${fmtFull(s.ended_at!)}, ${played(s.id)}${bestOf(s.id)}`} subtitleLines={3} onPress={() => router.push(`/season/${s.id}`)} />)}</Group>
        ) : (
          <Text tone="dim">Le stagioni concluse finiscono qui, con classifiche e premi.</Text>
        )}
      </Section>
      {canGovern && season && (
        <Section title="Chiudi la stagione">
          <Text tone="dim">Si assegnano i premi e le classifiche stagionali ripartono da zero. L&apos;Overall riparte in base a com&apos;è andata: chi finisce a 90 ricomincia da 75, non da 60. Statistiche di carriera e partite in programma restano.</Text>
          <Field label="Prossima stagione" testID="next-season" value={next} onChangeText={setNext} maxLength={30} />
          <Button
            testID="close-season"
            kind="secondary"
            title={`Archivia ${season.name}`}
            busy={close.busy}
            disabled={!next.trim()}
            onPress={() => confirm(`Archiviare ${season.name}?`, `Da adesso si gioca per ${next.trim()}. L'archivio non si riapre.`, 'Archivia', () => close.run(), false)}
          />
        </Section>
      )}
    </Screen>
  );
}
