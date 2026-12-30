import { Platform } from 'react-native';
import { NativeTabs } from 'expo-router/native-tabs';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { openBallotsQuery } from '@/data/queries';
import { setBadge } from '@/lib/push';
import { useCurrentLeague } from '@/state/session';
import { font, useTheme } from '@/theme';

const TABS = [
  { name: 'home', label: 'Home', sf: { default: 'house', selected: 'house.fill' }, drawable: 'tab_home' },
  { name: 'matches', label: 'Partite', sf: { default: 'calendar', selected: 'calendar' }, drawable: 'tab_matches' },
  { name: 'rankings', label: 'Classifiche', sf: { default: 'list.number', selected: 'list.number' }, drawable: 'tab_rankings' },
  { name: 'players', label: 'Giocatori', sf: { default: 'person.3', selected: 'person.3.fill' }, drawable: 'tab_players' },
  { name: 'me', label: 'Profilo', sf: { default: 'person.crop.circle', selected: 'person.crop.circle.fill' }, drawable: 'tab_me' },
] as const;

/** Barra di sistema: Liquid Glass su iOS, Material 3 su Android. */
export default function TabsLayout() {
  const { c } = useTheme();
  const { league } = useCurrentLeague();
  const { data: ballots } = useQuery(openBallotsQuery);
  const waiting = ballots?.filter((b) => b.league_id === league.id).length ?? 0;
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
      badgeTextColor={c.bg}
      minimizeBehavior="onScrollDown"
      // Android di suo scrive solo il nome della scheda aperta: si vogliono tutti e cinque, come su iPhone
      labelVisibilityMode="labeled">
      {TABS.map((t) => (
        <NativeTabs.Trigger key={t.name} name={t.name} contentStyle={{ backgroundColor: c.bg }}>
          {/* su Android i disegni sono in plugins/with-android-look.js */}
          <NativeTabs.Trigger.Icon sf={t.sf} drawable={t.drawable} />
          <NativeTabs.Trigger.Label>{t.label}</NativeTabs.Trigger.Label>
          {/* Android non sa fare il pallino piccolo da qui: meglio il numero di pagelle da fare che un bollino vuoto */}
          {t.name === 'home' && waiting > 0 ? <NativeTabs.Trigger.Badge>{Platform.OS === 'android' ? String(waiting) : undefined}</NativeTabs.Trigger.Badge> : null}
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
