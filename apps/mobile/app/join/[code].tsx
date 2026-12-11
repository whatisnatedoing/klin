import { useEffect } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { normaliseInviteCode } from '@klin/validation';
import { usePendingInvite } from '@/lib/pending-invite';

// klin://join/CODE. Remember the code, then let the app's front door (app/index.tsx) decide where this person belongs:
// the sign-up screens if they have no account yet, the review screen if they do.
export default function JoinLink() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const router = useRouter();
  const set = usePendingInvite((s) => s.set);
  useEffect(() => {
    set(normaliseInviteCode(code ?? ''));
    router.replace('/');
  }, [code, router, set]);
  return null;
}
