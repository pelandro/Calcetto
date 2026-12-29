import { router } from 'expo-router';
import { useState } from 'react';
import { api, useAction } from '@/data/actions';
import { count, fmtFull, fmtShort } from '@/lib/format';
import { useLeagueData } from '@/state/league-data';
import { useCurrentLeague } from '@/state/session';
import { Button } from '@/ui/Button';
import { confirm } from '@/ui/dialog';
import { Field } from '@/ui/Field';
import { useToast } from '@/ui/feedback';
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
  const { seasons, season, matches } = useLeagueData();
  const toast = useToast();
  const [name, setName] = useState(season?.name ?? '');
  const [next, setNext] = useState(following(season?.name ?? ''));
  const opts = (message: string) => ({ leagueId: league.id, onSuccess: () => toast(message), onError: (e: Error) => toast(e.message, 'error') });
  const rename = useAction(() => api.renameSeason(season!.id, name), opts('Stagione rinominata'));
  const close = useAction(() => api.closeSeason(season!.id, next), {
    ...opts(''),
    onSuccess: () => { const id = season!.id; toast('Stagione archiviata'); router.replace(`/season/${id}`); },
  });
  const played = (id: string) => count(matches.filter((m) => m.season_id === id && m.score_a !== null && m.status !== 'cancelled').length, 'partita', 'partite');
  const archived = seasons.filter((s) => s.status === 'archived');

  return (
    <Screen refresh>
      {season && (
        <Section title={season.name}>
          <Text tone="dim">In corso dal {fmtFull(season.started_at)}, {played(season.id)}.</Text>
          {canGovern && (
            <>
              <Field label="Nome" testID="season-name" value={name} onChangeText={setName} maxLength={30} />
              {name.trim() !== season.name && <Button kind="secondary" title="Rinomina" busy={rename.busy} disabled={!name.trim()} onPress={() => rename.run()} />}
            </>
          )}
        </Section>
      )}
      <Section title="Archivio">
        {archived.length ? (
          <Group>{archived.map((s) => <Row key={s.id} testID={`season-${s.name}`} title={s.name} subtitle={`${fmtShort(s.started_at)} - ${fmtFull(s.ended_at!)}, ${played(s.id)}`} onPress={() => router.push(`/season/${s.id}`)} />)}</Group>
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
