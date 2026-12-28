import { useQuery } from '@tanstack/react-query';
import { Tabs } from 'expo-router/js-tabs';
import CalendarDays from 'lucide-react-native/icons/calendar-days';
import CircleUserRound from 'lucide-react-native/icons/circle-user-round';
import House from 'lucide-react-native/icons/house';
import ListOrdered from 'lucide-react-native/icons/list-ordered';
import UsersRound from 'lucide-react-native/icons/users-round';
import { openBallotsQuery } from '@/data/queries';
import { useCurrentLeague } from '@/state/session';
import { font, useTheme } from '@/theme';

const TABS = [
  { name: 'home', label: 'Home', icon: House },
  { name: 'matches', label: 'Partite', icon: CalendarDays },
  { name: 'rankings', label: 'Classifiche', icon: ListOrdered },
  { name: 'players', label: 'Giocatori', icon: UsersRound },
  { name: 'me', label: 'Profilo', icon: CircleUserRound },
] as const;

/** Solo per anteprima e test nel browser: sui telefoni la barra e' quella di sistema (_layout.tsx). */
export default function WebTabsLayout() {
  const { c, isDark } = useTheme();
  const { league } = useCurrentLeague();
  const waiting = (useQuery(openBallotsQuery).data ?? []).some((b) => b.league_id === league.id);
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: c.bg },
        // imita la barra sospesa di iOS
        tabBarStyle: { position: 'absolute', left: 16, right: 16, bottom: 16, marginHorizontal: 16, height: 66, paddingTop: 8, paddingBottom: 8, borderRadius: 33, borderTopWidth: 0, backgroundColor: isDark ? 'rgba(34, 29, 27, 0.82)' : 'rgba(255, 255, 255, 0.82)', backdropFilter: 'blur(22px)', boxShadow: '0 8px 28px rgba(10, 16, 30, 0.18)' } as object,
        tabBarActiveTintColor: c.accentInk,
        tabBarInactiveTintColor: c.dim,
        tabBarLabelStyle: { fontFamily: font.medium, fontSize: 11 },
      }}>
      {TABS.map((t) => (
        <Tabs.Screen key={t.name} name={t.name} options={{ title: t.label, tabBarButtonTestID: `tab-${t.name}`, tabBarBadge: t.name === 'home' && waiting ? '' : undefined, tabBarBadgeStyle: { backgroundColor: c.warm, minWidth: 10, height: 10 }, tabBarIcon: ({ color }) => <t.icon size={24} color={color as string} strokeWidth={2} /> }} />
      ))}
    </Tabs>
  );
}
