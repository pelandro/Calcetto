import { View } from 'react-native';
import { ProfileForm } from '@/components/ProfileForm';
import { useSession } from '@/state/session';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

export default function Onboarding() {
  const { profile, signOut } = useSession();
  if (!profile) return null;
  return (
    <Screen title="La tua carta">
      <ProfileForm
        profile={profile}
        submitLabel="Continua"
        // salvato il profilo, la guardia di navigazione porta da sola al passo successivo
        onSaved={() => {}}
        header={<Text tone="dim">Come ti vedono gli amici. Puoi cambiare tutto quando vuoi.</Text>}
      />
      <View><Button kind="plain" title="Esci" onPress={() => void signOut()} /></View>
    </Screen>
  );
}
