import { useEffect, useRef } from 'react';
import { usePathname, useRouter } from 'expo-router';
import { useSession } from '../session/SessionProvider';
import { useIncoming } from './hooks';

/** While the app is open, a call that starts ringing brings up the call screen on its own. Renders nothing. */
export function IncomingHost() {
  const router = useRouter();
  const path = usePathname();
  const { session, space } = useSession();
  const incoming = useIncoming(space?.id, session?.user.id);
  const shown = useRef<string | null>(null);
  useEffect(() => {
    if (!incoming || shown.current === incoming.id || path.startsWith('/call/')) return;
    shown.current = incoming.id;
    router.push({ pathname: '/call/[id]', params: { id: incoming.id } });
  }, [incoming, path, router]);
  return null;
}
