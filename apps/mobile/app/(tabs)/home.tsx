import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useIsFocused, useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { KMark } from '@/components/KMark';
import { Avatar } from '@/components/Avatar';
import { Display } from '@/components/Display';
import { Heart } from '@/components/Glyph';
import { Notice } from '@/components/Notice';
import { PageSafe, Screen } from '@/components/Screen';
import { useTabInset } from '@/components/TabBar';
import { Text } from '@/components/Text';
import { greeting } from '@/features/home/together';
import { GlowCell, LastMessageTile, LatestMemoryCard } from '@/features/home/Tiles';
import { NextEvent } from '@/features/calendar/NextEvent';
import { TogetherBlock } from '@/features/together/TogetherCard';
import { Hero } from '@/features/home/Hero';
import { AnniversaryTile } from '@/features/anniversary/Tile';
import { DailyTile } from '@/features/daily/Tile';
import { MoodTile } from '@/features/mood/Tile';
import { DiaryTile } from '@/features/diary/Tile';
import { LettersTile } from '@/features/letters/Tile';
import { PlanTile } from '@/features/bucket/Tile';
import { StreakTile } from '@/features/streaks/Tile';
import { NotificationsNudge } from '@/features/notifications/Nudge';
import { createInvitation } from '@/features/pairing/api';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

export default function Home() {
  const router = useRouter();
  const { c, space } = useTheme();
  const { state, space: mySpace, profile, session, endedSpace } = useSession();
  const focused = useIsFocused();
  const inset = useTabInset();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const partner = mySpace?.partnerName ? (mySpace.partnerNickname || mySpace.partnerName) : null;
  const me = profile?.first_name ?? null;

  const newCode = async () => {
    setBusy(true); setError(null);
    const { data, error: err } = await createInvitation();
    setBusy(false);
    if (err) return setError(dbMessage(err));
    if (!data?.ok) return setError('You have created several codes in the last hour. Wait a little and try again.');
    router.push({ pathname: '/invite', params: { code: data.code, expires: data.expires_at } });
  };

  if (state === 'archive' && endedSpace) {
    const until = new Date(endedSpace.readOnlyUntil).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    const gone = endedSpace.partnerName ? `Your space with ${endedSpace.partnerName} has ended` : 'Your space has ended';
    return (
      <Screen tabbed footer={<><Button label="Start something new" onPress={() => router.push('/(pairing)/start')} /><Button label="Account" kind="quiet" onPress={() => router.push('/account')} /></>}>
        <View style={{ flex: 1, justifyContent: 'center', gap: space[5] }}>
          <GlowCell padding={24}>
            <View style={{ gap: space[6] }}>
              <KMark height={64} />
              <Display size={36} accessibilityRole="text">{gone}</Display>
            </View>
          </GlowCell>
          <Text tone="textSecondary">{`You can still read your chat and your memories until ${until}. You cannot add to them. After that day everything in the space is removed for good.`}</Text>
          <Text tone="textSecondary">Photos and videos in the chat can be saved to your phone before then.</Text>
        </View>
      </Screen>
    );
  }

  if (state === 'waiting') {
    return (
      <Screen tabbed footer={<Button label="Get a new code to share" onPress={newCode} busy={busy} />}>
        <View style={{ flex: 1, justifyContent: 'center', gap: space[5] }}>
          <GlowCell padding={24}>
            <View style={{ gap: space[6] }}>
              <KMark height={64} />
              <Display size={36} accessibilityRole="text">Waiting for your partner</Display>
            </View>
          </GlowCell>
          <Text tone="textSecondary">Your space is ready as soon as they join. You will see it here, with no need to refresh. Codes cannot be shown again once you leave the screen, so if you lost it, get a new one and the old one stops working.</Text>
          {error ? <Notice>{error}</Notice> : null}
        </View>
      </Screen>
    );
  }

  const meId = session?.user.id;
  const hour = new Date().getHours();
  const hello = greeting(hour);

  return (
    <PageSafe edges={['left', 'right']}>
      {focused ? <StatusBar style="light" /> : null}
      <ScrollView bounces={false} overScrollMode="never" contentContainerStyle={{ paddingBottom: inset, gap: space[5] }} showsVerticalScrollIndicator={false}>
        <Hero>
          <View style={{ gap: space[5] }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View accessible accessibilityLabel={partner ? `You and ${partner}` : 'Your space'} style={{ flexDirection: 'row' }}>
                <Avatar name={me} path={profile?.avatar_path} tone="rose" size={40} />
                <View style={{ marginLeft: -10 }}><Avatar name={mySpace?.partnerName} path={mySpace?.partnerAvatarPath} tone="terracotta" size={40} /></View>
              </View>
              {state === 'paired' && partner ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`Say thank you to ${partner}`} onPress={() => router.push('/thanks')} style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: 'rgba(246,237,231,0.35)', alignItems: 'center', justifyContent: 'center' }}>
                  <Heart color="#F6EDE7" size={18} />
                </Pressable>
              ) : null}
            </View>
            <Display size={40} accessibilityRole="header" style={{ color: '#F6EDE7' }}>{me ? `${hello},\n${me}` : hello}</Display>
            {mySpace?.startedOn ? (
              <Pressable accessibilityRole="button" accessibilityHint="Opens your anniversary" onPress={() => router.push('/anniversary')}>
                <TogetherBlock startedOn={mySpace.startedOn} onDark size={76} />
              </Pressable>
            ) : (
              <View style={{ alignItems: 'flex-start' }}><Button label="When did you get together?" kind="secondary" onPress={() => router.push('/together-since')} /></View>
            )}
          </View>
        </Hero>

        {state === 'paired' && mySpace && meId ? (
          <View style={{ paddingHorizontal: space[5], gap: space[3] }}>
            <AnniversaryTile startedOn={mySpace.startedOn} />
            <DailyTile relationshipId={mySpace.id} partnerName={partner ?? 'Your partner'} />
            <NotificationsNudge partnerName={partner ?? 'your partner'} />
            <View style={{ flexDirection: 'row', gap: space[3] }}>
              <MoodTile relationshipId={mySpace.id} userId={meId} partnerName={partner ?? 'Your partner'} />
              <DiaryTile userId={meId} partnerName={partner ?? 'Your partner'} />
            </View>
            <LettersTile userId={meId} partnerName={partner ?? 'Your partner'} />
            <PlanTile />
            <StreakTile />
            <View style={{ flexDirection: 'row', gap: space[3] }}>
              <NextEvent relationshipId={mySpace.id} />
              <LastMessageTile relationshipId={mySpace.id} meId={meId} meName={me} partnerName={partner ?? 'your partner'} />
            </View>
            <LatestMemoryCard relationshipId={mySpace.id} />
          </View>
        ) : null}
      </ScrollView>
    </PageSafe>
  );
}
