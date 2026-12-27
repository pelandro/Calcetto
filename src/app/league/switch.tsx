import { router } from 'expo-router';
import { useSession } from '@/state/session';
import { useTheme } from '@/theme';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/icons';
import { Group, Row } from '@/ui/List';
import { Sheet } from '@/ui/Sheet';

export default function SwitchLeague() {
  const { c } = useTheme();
  const { leagues, league, selectLeague } = useSession();
  const go = (path: '/league' | '/league/new' | '/league/join') => { router.back(); router.push(path); };
  return (
    <Sheet title="Le tue leghe">
      <Group>
        {(leagues ?? []).map((l) => (
          <Row
            key={l.id}
            testID={`league-${l.name}`}
            title={l.name}
            right={l.id === league?.id ? <Icon name="check" color={c.accentInk} /> : undefined}
            chevron={false}
            onPress={() => { selectLeague(l.id); router.back(); }}
          />
        ))}
      </Group>
      <Button kind="secondary" icon="settings" title="Gestisci questa lega" onPress={() => go('/league')} />
      <Button testID="join-another" kind="plain" title="Entra in un'altra lega" onPress={() => go('/league/join')} />
      <Button testID="create-another" kind="plain" title="Crea una lega" onPress={() => go('/league/new')} />
    </Sheet>
  );
}
