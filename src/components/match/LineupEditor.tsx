import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { changeSide, enter, flip, formationsFor, joinSide, move, placesOf, playedRoles, reshape, withThem, type Lineup, type Target } from '@/domain/lineup';
import type { Side } from '@/domain/types';
import { ROLE_NAME, ROLES } from '@/domain/roles';
import { tick } from '@/lib/haptics';
import { useLeagueData } from '@/state/league-data';
import { radius, useTheme } from '@/theme';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { Chip, Chips, Segmented } from '@/ui/controls';
import { Icon } from '@/ui/icons';
import { Text } from '@/ui/Text';
import { Pitch } from './Pitch';

interface Props {
  lineup: Lineup;
  onChange: (l: Lineup) => void;
  teams: Record<Side, string>;
  /** Chi si puo' aggiungere. Se manca, chi c'e' non si puo' neanche togliere. */
  pool?: string[];
  poolTitle?: string;
}

/**
 * La squadra sul campo, da sistemare a tocchi: due giocatori si scambiano, un giocatore e un posto libero
 * lo spostano. Un tocco, una cosa: niente da trascinare, cosi' funziona anche con il lettore di schermo.
 * Fra di noi ci sono due campi, uno per squadra, e si sistemano allo stesso modo.
 */
export function LineupEditor({ lineup, onChange, teams, ...rest }: Props) {
  const [side, setSide] = useState<Side>('A');
  if (!lineup.rival) return <Team lineup={lineup} onChange={onChange} opponent={teams.B} {...rest} />;
  const theirs = side === 'B';
  return (
    <View style={{ gap: 18 }}>
      <Segmented value={side} onChange={setSide} options={[{ value: 'A', label: teams.A, testID: 'side-A' }, { value: 'B', label: teams.B, testID: 'side-B' }]} />
      <Team key={side} lineup={theirs ? flip(lineup) : lineup} onChange={(l) => onChange(theirs ? flip(l) : l)} opponent={theirs ? teams.A : teams.B} {...rest} />
    </View>
  );
}

/** La squadra di casa della formazione che riceve: per l'altra gliela si passa girata. */
function Team({ lineup, onChange, opponent, pool, poolTitle }: Omit<Props, 'teams'> & { opponent: string }) {
  const { c } = useTheme();
  const { member, name, skills } = useLeagueData();
  // selezionato: un giocatore, oppure un posto libero in attesa di qualcuno
  const [chosen, setChosen] = useState<string | number | null>(null);
  const [choosing, setChoosing] = useState(false);
  const places = placesOf(lineup.formation);
  const n = places.length;
  const all = [...lineup.field, ...lineup.bench, ...lineup.others];
  const player = typeof chosen === 'string' && all.includes(chosen) ? chosen : null;
  const spot = player ? lineup.field.indexOf(player) : typeof chosen === 'number' && chosen < n && !lineup.field[chosen] ? chosen : -1;
  const role = player ? playedRoles(lineup, skills)[player] : null;

  const apply = (l: Lineup) => { tick(); setChosen(null); onChange(l); };
  const send = (to: Target) => player && apply(move(lineup, player, to));
  // fra di noi l'altra squadra ha un campo suo: non si elenca qui sotto
  const listed = lineup.rival ? [] : lineup.others;

  const onSpot = (i: number) => {
    const id = lineup.field[i];
    if (player && player !== id) return apply(move(lineup, player, i));
    tick();
    setChosen(player || chosen === i ? null : (id ?? i));
  };
  /** Un nome fuori dal campo: va nel posto scelto, prende il posto di chi e' scelto, oppure si sceglie. */
  const onName = (id: string, fromPool?: boolean) => {
    if (spot >= 0 && player !== id) return apply(move(lineup, id, spot));
    if (fromPool) return apply(enter(lineup, id, skills));
    tick();
    setChosen(player === id ? null : id);
  };

  const names = (title: string, ids: string[], fromPool?: boolean) => ids.length > 0 && (
    <View style={{ gap: 10 }}>
      <Text v="label">{title}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {ids.map((id) => {
          const on = player === id;
          return (
            <Pressable
              key={id}
              testID={`${fromPool ? 'add' : 'pick'}-${name(id)}`}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={fromPool ? `Aggiungi ${name(id)}` : name(id)}
              onPress={() => onName(id, fromPool)}
              style={({ pressed }) => [styles.name, { backgroundColor: on ? c.highlight : fromPool ? 'transparent' : c.surface, borderColor: fromPool ? c.chalkStrong : 'transparent' }, fromPool && { borderStyle: 'dashed' }, pressed && { opacity: 0.5 }]}>
              <Avatar member={member(id)} size={30} />
              <Text v="smallStrong" style={{ color: on ? c.onHighlight : c.text }}>{name(id)}</Text>
              {fromPool && <Icon name="plus" size={16} color={c.accentInk} />}
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  const known = formationsFor(n);
  const formations = known.includes(lineup.formation) ? known : [lineup.formation, ...known];
  return (
    <View style={{ gap: 18 }}>
      {choosing ? (
        <Chips value={lineup.formation} onChange={(f) => { setChosen(null); onChange(reshape(lineup, f, skills)); }} options={formations.map((f) => ({ value: f, label: f }))} />
      ) : formations.length > 1 && (
        <Button testID="formation" small kind="plain" title={`Modulo ${lineup.formation}, cambia`} onPress={() => setChoosing(true)} style={{ alignSelf: 'flex-start', paddingHorizontal: 0, marginVertical: -8 }} />
      )}
      <View style={{ gap: 10 }}>
        <Pitch lineup={lineup} selected={spot >= 0 ? spot : undefined} onSpot={onSpot} />
        <View accessibilityLiveRegion="polite" style={[styles.panel, { backgroundColor: c.surface }]}>
          {player ? (
            <>
              <Text v="small"><Text v="smallStrong">{name(player)}, {ROLE_NAME[role!].toLowerCase()}.</Text> {spot >= 0 ? 'Tocca con chi scambiarlo o dove metterlo.' : 'Tocca il suo posto in campo.'}</Text>
              {spot < 0 && (
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {ROLES.map((r) => (
                    <View key={r} style={{ flex: 1 }}><Chip testID={`as-${r}`} label={r} on={r === role} filled onPress={() => onChange({ ...lineup, roles: { ...lineup.roles, [player]: r } })} /></View>
                  ))}
                </View>
              )}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {!lineup.bench.includes(player) && <Button testID="to-bench" small kind="secondary" title="In panchina" onPress={() => send('bench')} />}
                {!lineup.others.includes(player) && <Button testID="to-others" small kind="secondary" title={lineup.rival ? joinSide(opponent) : withThem(opponent)} onPress={() => apply(changeSide(lineup, player, skills))} style={{ flexShrink: 1 }} />}
                {pool && <Button testID="to-out" small kind="remove" title="Non ha giocato" onPress={() => send('out')} />}
              </View>
            </>
          ) : (
            <Text v="small" tone="dim">{spot >= 0 ? `${ROLE_NAME[places[spot].role]}: tocca chi ci va.` : 'Tocca un giocatore, poi un altro per scambiarli o un posto libero per spostarlo.'}</Text>
          )}
        </View>
      </View>
      {names('In panchina', lineup.bench)}
      {names(withThem(opponent), listed)}
      {pool && names(poolTitle ?? '', pool, true)}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderRadius: radius.control, padding: 14, gap: 12, minHeight: 68, justifyContent: 'center' },
  name: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1.5, borderRadius: 24, paddingLeft: 6, paddingRight: 13, minHeight: 44 },
});
