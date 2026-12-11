import { ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useSession } from '@/features/session/SessionProvider';
import { homeFor } from '@/features/session/state';
import { usePendingInvite } from '@/lib/pending-invite';
import { useTheme } from '@/lib/theme';

// The front door. Everything that is not sure where to go (a fresh launch, a changed sign-in state, a join link) lands
// here and is sent to the right place.
export default function Index() {
  const { state } = useSession();
  const pending = usePendingInvite((s) => s.code);
  const clear = usePendingInvite((s) => s.set);
  const { c } = useTheme();

  if (state === 'loading') return <View style={{ flex: 1, backgroundColor: c.bgCanvas, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={c.textPrimary} /></View>;
  if (pending && (state === 'unpaired' || state === 'archive')) return <Redirect href={{ pathname: '/(pairing)/review', params: { code: pending } }} />;
  // A code that arrived while they were already in a space, or already finished with, is dropped rather than kept around.
  if (pending && (state === 'waiting' || state === 'paired')) clear(null);
  return <Redirect href={homeFor(state) as never} />;
}
