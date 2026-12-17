import 'react-native-get-random-values';
import { useEffect } from 'react';
import { Text as RNText, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DMSans_400Regular, DMSans_500Medium, DMSans_700Bold, useFonts } from '@expo-google-fonts/dm-sans';
import { Outfit_600SemiBold, Outfit_400Regular } from '@expo-google-fonts/outfit';
import { useStoreIdentity } from '@/features/plus/hooks';
import { IncomingHost } from '@/features/calls/IncomingHost';
import { LocationPublisher } from '@/features/location/Publisher';
import { useOpenFromNotification, useRegisterDevice } from '@/features/notifications/hooks';
import { SessionProvider, useSession } from '@/features/session/SessionProvider';
import { guards } from '@/features/session/state';
import { env } from '@/lib/env';
import { startCrashReporting, wrapRoot } from '@/lib/observability';
import { ThemeProvider, useTheme } from '@/lib/theme';
import { pageOf } from '@/lib/tone';

startCrashReporting();
void SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 15_000, refetchOnReconnect: true } },
});

function Routes() {
  const { state, session } = useSession();
  const { c, dark } = useTheme();
  const g = guards(state);
  useStoreIdentity(session?.user.id);
  useRegisterDevice(g.space);
  useOpenFromNotification(g.space);
  return (
    <>
      <StatusBar style={dark ? 'light' : 'dark'} />
      {g.space ? <IncomingHost /> : null}
      {g.space ? <LocationPublisher /> : null}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: pageOf(c, dark, 'cream').color } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="join/[code]" />
        <Stack.Protected guard={g.auth}><Stack.Screen name="(auth)" /></Stack.Protected>
        <Stack.Protected guard={g.onboarding}><Stack.Screen name="(onboarding)" /></Stack.Protected>
        <Stack.Protected guard={g.restore}><Stack.Screen name="restore" /></Stack.Protected>
        <Stack.Protected guard={g.pairing}><Stack.Screen name="(pairing)" /></Stack.Protected>
        <Stack.Protected guard={g.invite}><Stack.Screen name="invite" /></Stack.Protected>
        <Stack.Protected guard={g.space}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="call/[id]" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="calls" />
          <Stack.Screen name="plus" />
          <Stack.Screen name="together-since" options={{ presentation: 'modal' }} />
          <Stack.Screen name="profile-name" options={{ presentation: 'modal' }} />
          <Stack.Screen name="nickname" options={{ presentation: 'modal' }} />
          <Stack.Screen name="notifications" />
          <Stack.Screen name="assistant/index" />
          <Stack.Screen name="assistant/attach" options={{ presentation: 'modal' }} />
          <Stack.Screen name="assistant/settings" />
          <Stack.Screen name="daily/index" />
          <Stack.Screen name="daily/history" />
          <Stack.Screen name="mood/index" />
          <Stack.Screen name="mood/history" />
          <Stack.Screen name="diary/index" />
          <Stack.Screen name="diary/write" options={{ gestureEnabled: false }} />
          <Stack.Screen name="diary/[id]" />
          <Stack.Screen name="diary/search" />
          <Stack.Screen name="letters/index" />
          <Stack.Screen name="letters/write" options={{ gestureEnabled: false }} />
          <Stack.Screen name="letters/[id]" />
          <Stack.Screen name="plan/index" />
          <Stack.Screen name="ideas/index" />
          <Stack.Screen name="ideas/[id]" />
          <Stack.Screen name="bucket/index" />
          <Stack.Screen name="bucket/edit" />
          <Stack.Screen name="bucket/[id]" />
          <Stack.Screen name="bucket/attach" />
          <Stack.Screen name="lists/index" />
          <Stack.Screen name="lists/[id]" />
          <Stack.Screen name="places/index" />
          <Stack.Screen name="places/edit" />
          <Stack.Screen name="places/[id]" />
          <Stack.Screen name="songs/index" />
          <Stack.Screen name="songs/edit" />
          <Stack.Screen name="songs/playlist/new" />
          <Stack.Screen name="songs/playlist/[id]" />
          <Stack.Screen name="milestones/index" />
          <Stack.Screen name="milestones/edit" options={{ presentation: 'modal' }} />
          <Stack.Screen name="timeline/index" />
          <Stack.Screen name="recap" />
          <Stack.Screen name="anniversary" />
          <Stack.Screen name="chat-search" />
          <Stack.Screen name="thanks" options={{ presentation: 'modal' }} />
          <Stack.Screen name="streaks/index" />
          <Stack.Screen name="surprises/index" />
          <Stack.Screen name="distance/index" />
          <Stack.Screen name="location/index" />
          <Stack.Screen name="memory/new" options={{ presentation: 'modal' }} />
          <Stack.Screen name="memory/edit" options={{ presentation: 'modal' }} />
          <Stack.Screen name="memory/[id]" />
          <Stack.Screen name="albums/index" />
          <Stack.Screen name="albums/[id]" />
          <Stack.Screen name="albums/edit" options={{ presentation: 'modal' }} />
          <Stack.Screen name="albums/pick" options={{ presentation: 'modal' }} />
          <Stack.Screen name="event/new" options={{ presentation: 'modal' }} />
          <Stack.Screen name="event/edit" options={{ presentation: 'modal' }} />
          <Stack.Screen name="event/[id]" />
        </Stack.Protected>
        <Stack.Protected guard={g.account}><Stack.Screen name="account" /></Stack.Protected>
      </Stack>
    </>
  );
}

function Root() {
  const [loaded, fontError] = useFonts({ DMSans_400Regular, DMSans_500Medium, DMSans_700Bold, Outfit_600SemiBold, Outfit_400Regular });
  useEffect(() => { if (loaded || fontError) void SplashScreen.hideAsync(); }, [loaded, fontError]);
  if (!loaded && !fontError) return null;

  // The app cannot work without a backend address. Say so plainly rather than failing in a way nobody can read.
  if (!env.configured) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#FFFFFF' }}>
        <RNText style={{ fontSize: 22, fontWeight: '700', color: '#17151C', marginBottom: 8 }}>Klin is not connected yet</RNText>
        <RNText style={{ fontSize: 16, color: '#5A545E' }}>Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in apps/mobile/.env, then restart the app. See .env.example.</RNText>
      </View>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <Routes />
      </SessionProvider>
    </QueryClientProvider>
  );
}

function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <Root />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

export default wrapRoot(RootLayout);
