import { useState } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';
import { useIsFocused, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import Constants from 'expo-constants';
import { Avatar } from '@/components/Avatar';
import { Card } from '@/components/Card';
import { Display } from '@/components/Display';
import { Glyph } from '@/components/Glyph';
import { TabIcon } from '@/components/TabIcon';
import { useTabInset } from '@/components/TabBar';
import { Segmented } from '@/components/Segmented';
import { Notice } from '@/components/Notice';
import { PageSafe } from '@/components/Screen';
import { Text } from '@/components/Text';
import { AccountPanel, PlusCard } from '@/features/account/AccountPanel';
import { changeAvatar, removeAvatar, setThemePreference } from '@/features/profile/api';
import { setLongDistance } from '@/features/home/api';
import { SwitchRow } from '@/features/notifications/Rows';
import { diffDays, todayIso } from '@/features/calendar/schedule';
import { Hero } from '@/features/home/Hero';
import { longDate } from '@/features/home/together';
import { WhereWeAreRow } from '@/features/location/Entry';
import { Row, RowIcon } from '@/features/profile/Row';
import { useAssistantToday } from '@/features/assistant/hooks';
import { profileLine } from '@/features/assistant/view';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';
import { useThemePreference, type ThemePreference } from '@/lib/theme-preference';

const CREAM = '#F6EDE7';

const THEMES: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'Match phone' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

function Group({ title }: { title: string }) {
  const { space } = useTheme();
  return <Text variant="caption" tone="textSecondary" accessibilityRole="header" style={{ marginTop: space[4], marginBottom: space[1], marginLeft: space[2], textTransform: 'uppercase', letterSpacing: 0.8 }}>{title}</Text>;
}

export default function Profile() {
  const router = useRouter();
  const { c, space } = useTheme();
  const focused = useIsFocused();
  const inset = useTabInset();
  const { profile, session, space: mySpace, refresh } = useSession();
  const preference = useThemePreference((s) => s.preference);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const userId = session?.user.id;
  const partner = mySpace?.partnerName ? (mySpace.partnerNickname || mySpace.partnerName) : null;

  const photo = async () => {
    if (!userId || busy) return;
    const has = !!profile?.avatar_path;
    const choose = async () => {
      setBusy(true); setError(null);
      const r = await changeAvatar(userId, profile?.avatar_path ?? null);
      if (r.ok) await refresh();
      else if (r.reason === 'failed') setError('That photo could not be saved. Check your connection and try another one.');
      setBusy(false);
    };
    const remove = async () => {
      if (!profile?.avatar_path) return;
      setBusy(true); setError(null);
      const { error: err } = await removeAvatar(userId, profile.avatar_path);
      if (err) setError(dbMessage(err)); else await refresh();
      setBusy(false);
    };
    if (!has) return void choose();
    Alert.alert('Profile photo', undefined, [
      { text: 'Choose a new photo', onPress: () => void choose() },
      { text: 'Remove photo', style: 'destructive', onPress: () => void remove() },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const pickTheme = async (value: ThemePreference) => {
    if (!userId) return;
    const before = preference;
    useThemePreference.getState().set(value);                     // change at once; undo if it does not save
    const { error: err } = await setThemePreference(userId, value);
    if (err) { useThemePreference.getState().set(before); setError(dbMessage(err)); }
  };

  const toggleDistance = async (on: boolean) => {
    if (!mySpace) return;
    setError(null);
    const { error: err } = await setLongDistance(mySpace.id, on);
    if (err) return setError(dbMessage(err));
    await refresh();
  };

  const INK = '#17151C';
  const assistant = useAssistantToday();
  const active = mySpace?.status === 'active';
  const together = mySpace?.status === 'active' ? mySpace.startedOn : null;
  const lead = mySpace?.status === 'active' && partner
    ? (together && diffDays(todayIso(), together) >= 0 ? `With ${partner} since ${longDate(together)}` : `With ${partner}`)
    : (session?.user.email ?? null);

  return (
    <PageSafe edges={['left', 'right']}>
      {focused ? <StatusBar style="light" /> : null}
      <ScrollView contentContainerStyle={{ paddingBottom: inset }} showsVerticalScrollIndicator={false}>
        <Hero>
          <View style={{ flexDirection: 'row', marginTop: space[2] }}>
            <Pressable accessibilityRole="button" accessibilityLabel={profile?.avatar_path ? 'Change or remove your profile photo' : 'Add a profile photo'} onPress={photo} disabled={busy} style={{ opacity: busy ? 0.5 : 1 }}>
              <Avatar name={profile?.first_name} path={profile?.avatar_path} tone="rose" size={64} />
              <View aria-hidden style={{ position: 'absolute', right: -2, bottom: -2, width: 26, height: 26, borderRadius: 13, backgroundColor: CREAM, borderWidth: 2, borderColor: '#1E1B24', alignItems: 'center', justifyContent: 'center' }}>
                <Glyph name="camera" color={INK} size={13} />
              </View>
            </Pressable>
            {mySpace?.status === 'active' && partner ? (
              <View style={{ marginLeft: -12 }}><Avatar name={mySpace.partnerName} path={mySpace.partnerAvatarPath} tone="terracotta" size={64} /></View>
            ) : null}
          </View>
          <Display size={36} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ color: CREAM, marginTop: space[3] }}>{profile?.first_name ?? 'You'}</Display>
          {lead ? <Text numberOfLines={1} style={{ color: 'rgba(246,237,231,0.78)', marginTop: space[2] }}>{lead}</Text> : null}
        </Hero>

        <View style={{ padding: space[5], paddingTop: space[4], gap: space[2] }}>
          {error ? <Notice>{error}</Notice> : null}
          <PlusCard />

          <Group title="You" />
          <Row tile={c.roseFill} icon={<TabIcon name="profile" color={INK} size={20} />} title="Your name" value={profile?.first_name ?? 'Not set'} onPress={() => router.push('/profile-name')} />
          <Row tile={c.sageFill} icon={<RowIcon name="bell" color={INK} />} title="Notifications" label="Notifications. Choose what Klin tells you about" hint="Opens notification settings" onPress={() => router.push('/notifications')} />
          <Card padding={0} style={{ borderRadius: 22 }}>
            <View style={{ paddingVertical: space[4], paddingHorizontal: space[4], gap: space[3] }}>
              <Text variant="bodyStrong" style={{ fontFamily: 'DMSans_700Bold' }}>Appearance</Text>
              <Segmented label="Appearance" value={preference} onChange={(v) => void pickTheme(v)} options={THEMES} />
            </View>
          </Card>

          {active ? <>
            <Group title="Us" />
            {partner ? <Row tile={c.bgSunken} icon={<TabIcon name="profile" color={c.textPrimary} size={20} />} title={`What you call ${mySpace.partnerName}`} value={mySpace.partnerNickname ? `${mySpace.partnerNickname}. Only you see this.` : 'Add a nickname that only you see'} onPress={() => router.push('/nickname')} /> : null}
            <Row tile={c.terracottaFill} icon={<TabIcon name="calendar" color={INK} size={20} />} title="Together since" value={together ? longDate(together) : 'Add the day you got together'} onPress={() => router.push('/together-since')} />
            <Row tile={c.bgSunken} icon={<RowIcon name="spark" color={c.textPrimary} />} title="Streaks" value="Off until you both turn them on" label="Streaks. Off until you both turn them on" hint="Opens streaks" onPress={() => router.push('/streaks')} />
            <WhereWeAreRow />
            <Card padding={0} style={{ borderRadius: 22 }}>
              <SwitchRow label="Long distance" hint="Shows each other's local time and the next visit. Uses your phone's time zone, never your location." value={!!mySpace.longDistance} onChange={(v) => { void toggleDistance(v); }} />
            </Card>
          </> : null}

          <Group title="Assistant" />
          <Row tile={c.bgSunken} icon={<RowIcon name="bubble" color={c.textPrimary} />} title="Assistant" value={profileLine(assistant.data, !assistant.isLoading && !assistant.isError)}
            label={`Assistant. ${profileLine(assistant.data, !assistant.isLoading && !assistant.isError)}`} hint="Opens assistant settings, where you can turn it off or delete its chats" onPress={() => router.push('/assistant/settings')} />

          <Group title="Privacy and your data" />
          <AccountPanel header={false} parts={['privacy']} />

          <Group title="Account" />
          <AccountPanel header={false} parts={['account']} />
          <Text variant="caption" tone="textTertiary" style={{ textAlign: 'center', marginTop: space[3] }}>{`Klin ${Constants.expoConfig?.version ?? ''}`.trim()}</Text>
        </View>
      </ScrollView>
    </PageSafe>
  );
}
