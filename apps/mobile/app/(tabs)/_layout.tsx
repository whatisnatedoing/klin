import { Tabs } from 'expo-router';
import { TabBar } from '@/components/TabBar';
import { useCalendarLive } from '@/features/calendar/hooks';
import { useUnread } from '@/features/chat/useUnread';
import { useSession } from '@/features/session/SessionProvider';

// Only tabs for things that exist. Chat, Memories and Calendar appear once the couple is paired; the rest are added as each one ships.
export default function TabsLayout() {
  const { state, space } = useSession();
  useCalendarLive(state === 'paired' && space ? space.id : null);      // one live connection for the calendar, shared by its tab and Home
  const unread = useUnread(state === 'paired' && space ? space.id : null);
  const reading = state === 'paired' || state === 'archive';        // an ended space can be read, not added to
  return (
    <Tabs
      tabBar={(p) => <TabBar {...(p as unknown as Parameters<typeof TabBar>[0])} unread={{ chat: unread }} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="home" options={{ title: 'Home' }} />
      <Tabs.Screen name="chat" options={{ title: 'Chat', href: reading ? undefined : null, tabBarHideOnKeyboard: true }} />
      <Tabs.Screen name="memories" options={{ title: 'Memories', href: reading ? undefined : null }} />
      <Tabs.Screen name="calendar" options={{ title: 'Calendar', href: state === 'paired' ? undefined : null }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', href: state === 'archive' ? null : undefined }} />
    </Tabs>
  );
}
