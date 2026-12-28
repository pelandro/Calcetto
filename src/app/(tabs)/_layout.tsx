import { Platform } from 'react-native';
import { NativeTabs } from 'expo-router/native-tabs';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { openBallotsQuery } from '@/data/queries';
import { setBadge } from '@/lib/push';
import { useCurrentLeague } from '@/state/session';
import { font, useTheme } from '@/theme';

const TABS = [
  { name: 'home', label: 'Home', sf: { default: 'house', selected: 'house.fill' }, md: 'home' },
  { name: 'matches', label: 'Partite', sf: { default: 'calendar', selected: 'calendar' }, md: 'calendar_month' },
  { name: 'rankings', label: 'Classifiche', sf: { default: 'list.number', selected: 'list.number' }, md: 'leaderboard' },
  { name: 'players', label: 'Giocatori', sf: { default: 'person.3', selected: 'person.3.fill' }, md: 'groups' },
  { name: 'me', label: 'Profilo', sf: { default: 'person.crop.circle', selected: 'person.crop.circle.fill' }, md: 'account_circle' },
] as const;

/** Barra di sistema: Liquid Glass su iOS, Material 3 su Android. */
export default function TabsLayout() {
  const { c } = useTheme();
  const { league } = useCurrentLeague();
  const { data: ballots } = useQuery(openBallotsQuery);
  const waiting = ballots?.some((b) => b.league_id === league.id);
  const todo = ballots?.length;
  useEffect(() => { if (todo !== undefined) void setBadge(todo); }, [todo]);
  return (
    <NativeTabs
      backgroundColor={c.surface}
      tintColor={c.accentInk}
      iconColor={{ default: c.dim, selected: Platform.OS === 'android' ? c.onPrimary : c.accentInk }}
      indicatorColor={c.primary}
      labelStyle={{ default: { color: c.dim, fontFamily: font.medium }, selected: { color: c.text, fontFamily: font.semibold } }}
      badgeBackgroundColor={c.warm}
      minimizeBehavior="onScrollDown">
      {TABS.map((t) => (
        <NativeTabs.Trigger key={t.name} name={t.name} contentStyle={{ backgroundColor: c.bg }}>
          <NativeTabs.Trigger.Icon sf={t.sf} md={t.md} />
          <NativeTabs.Trigger.Label>{t.label}</NativeTabs.Trigger.Label>
          {t.name === 'home' && waiting ? <NativeTabs.Trigger.Badge /> : null}
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
