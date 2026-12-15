import { useRouter } from 'expo-router';
import { Band } from '@/components/Band';
import { Screen } from '@/components/Screen';
import { AccountPanel } from '@/features/account/AccountPanel';
import { useSession } from '@/features/session/SessionProvider';

export default function Account() {
  const router = useRouter();
  const { profile, session } = useSession();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <Screen band={<Band title={profile?.first_name ?? 'Your account'} lead={session?.user.email ?? null} onBack={back} />}>
      <AccountPanel header={false} />
    </Screen>
  );
}
