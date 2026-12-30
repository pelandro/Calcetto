import { router } from 'expo-router';
import { ProfileForm } from '@/components/ProfileForm';
import { useLeagueData } from '@/state/league-data';
import { useSession } from '@/state/session';
import { useToast } from '@/ui/feedback';
import { Screen } from '@/ui/Screen';

export default function EditProfile() {
  const { profile, league } = useSession();
  const { career, cardOf, member } = useLeagueData();
  const toast = useToast();
  if (!profile) return null;
  const id = league?.me.id;
  return (
    <Screen>
      <ProfileForm
        profile={profile}
        stats={id ? career.get(id) : undefined}
        card={id ? cardOf(id) : undefined}
        member={member(id)}
        submitLabel="Salva"
        onSaved={() => { toast('Profilo aggiornato'); router.back(); }}
      />
    </Screen>
  );
}
