import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Avatar } from '@/components/Avatar';
import { Card } from '@/components/Card';
import { Cell } from '@/components/Cell';
import { Display } from '@/components/Display';
import { Glyph } from '@/components/Glyph';
import { GoCircle } from '@/features/home/Tiles';
import { Segmented } from '@/components/Segmented';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { AccountPanel } from '@/features/account/AccountPanel';
import { changeAvatar, removeAvatar, setThemePreference } from '@/features/profile/api';
import { setLongDistance } from '@/features/home/api';
import { SwitchRow } from '@/features/notifications/Rows';
import { diffDays, todayIso } from '@/features/calendar/schedule';
import { grouped } from '@/features/home/together';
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

export default function Profile() {
  const router = useRouter();
  const { c, space } = useTheme();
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

  const row = { paddingVertical: space[4], minHeight: 64, justifyContent: 'center' as const };
  const divider = <View style={{ height: 1, backgroundColor: c.borderSubtle }} />;

  return (
    <Screen tabbed>
      <View style={{ gap: space[5] }}>
        <Cell
          fill="#1E1B24" gradient={['#35242F', '#1E1B24', '#2A2023']} ring={false} cut={40} radius={30} padding={22}
          washes={[{ x: 1, y: 0, rx: 0.7, ry: 1.2, color: '#F4B8C5', opacity: 0.38 }, { x: 0, y: 1, rx: 0.6, ry: 1, color: '#E9A77E', opacity: 0.22 }]}
          style={{ gap: space[5] }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[4] }}>
            <Pressable accessibilityRole="button" accessibilityLabel={profile?.avatar_path ? 'Change or remove your profile photo' : 'Add a profile photo'} onPress={photo} disabled={busy} style={{ opacity: busy ? 0.5 : 1 }}>
              <Avatar name={profile?.first_name} path={profile?.avatar_path} tone="rose" size={84} />
              <View aria-hidden style={{ position: 'absolute', right: -2, bottom: -2, width: 30, height: 30, borderRadius: 15, backgroundColor: CREAM, borderWidth: 3, borderColor: '#1E1B24', alignItems: 'center', justifyContent: 'center' }}>
                <Glyph name="camera" color="#17151C" size={14} />
              </View>
            </Pressable>
            <View style={{ flex: 1, gap: 2 }}>
              <Display size={34} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ color: CREAM }}>{profile?.first_name ?? 'You'}</Display>
              <Text variant="small" numberOfLines={1} style={{ color: '#D9D0D3' }}>{session?.user.email}</Text>
            </View>
          </View>
          {mySpace?.status === 'active' && partner ? (
            <View style={{ flexDirection: 'row', gap: space[2] }}>
              <View style={{ flex: 1, backgroundColor: 'rgba(246,237,231,0.1)', borderRadius: 20, paddingVertical: 12, paddingHorizontal: 14 }}>
                <Text variant="caption" style={{ color: '#D9D0D3' }}>With</Text>
                <Text variant="bodyStrong" numberOfLines={1} style={{ color: CREAM }}>{partner}</Text>
              </View>
              {mySpace.startedOn && diffDays(todayIso(), mySpace.startedOn) >= 0 ? (
                <View style={{ flex: 1, backgroundColor: 'rgba(246,237,231,0.1)', borderRadius: 20, paddingVertical: 12, paddingHorizontal: 14 }}>
                  <Text variant="caption" style={{ color: '#D9D0D3' }}>Together</Text>
                  <Text variant="bodyStrong" numberOfLines={1} style={{ color: CREAM }}>{`${grouped(diffDays(todayIso(), mySpace.startedOn))} days`}</Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </Cell>

        <View style={{ flexDirection: 'row', gap: space[3] }}>
          <Cell fill={c.roseFill} ring={false} cut={30} radius={26} padding={16} onPress={() => router.push('/notifications')} label="Notifications. Choose what Klin tells you about" hint="Opens notification settings" style={{ flex: 1, height: 116, justifyContent: 'flex-end' }}>
            <View style={{ gap: 2, paddingRight: 30 }}>
              <Display size={22} accessibilityRole="text" style={{ color: '#17151C' }}>Notifications</Display>
            </View>
            <GoCircle />
          </Cell>
          <Cell fill={c.terracottaFill} ring={false} cut={30} radius={26} padding={16} onPress={() => router.push('/streaks')} label="Streaks. Off until you both turn them on" hint="Opens streaks" style={{ flex: 1, height: 116, justifyContent: 'flex-end' }}>
            <View style={{ gap: 2, paddingRight: 30 }}>
              <Display size={22} accessibilityRole="text" style={{ color: '#17151C' }}>Streaks</Display>
            </View>
            <GoCircle />
          </Cell>
        </View>

        {error ? <Notice>{error}</Notice> : null}

        <Card padding={0}>
          <Pressable accessibilityRole="button" onPress={() => router.push('/profile-name')} style={[row, { paddingHorizontal: space[4], flexDirection: 'row', alignItems: 'center', gap: space[3] }]}>
            <View style={{ flex: 1 }}>
              <Text variant="bodyStrong">Your name</Text>
              <Text tone="textSecondary">{profile?.first_name ?? 'Not set'}</Text>
            </View>
            <Glyph name="chevronRight" color={c.textTertiary} size={18} />
          </Pressable>
          {mySpace?.status === 'active' && partner ? (
            <>
              {divider}
              <Pressable accessibilityRole="button" onPress={() => router.push('/nickname')} style={[row, { paddingHorizontal: space[4], flexDirection: 'row', alignItems: 'center', gap: space[3] }]}>
                <View style={{ flex: 1 }}>
                  <Text variant="bodyStrong">What you call {mySpace.partnerName}</Text>
                  <Text tone="textSecondary">{mySpace.partnerNickname ? `${mySpace.partnerNickname}. Only you see this.` : 'Add a nickname that only you see'}</Text>
                </View>
                <Glyph name="chevronRight" color={c.textTertiary} size={18} />
              </Pressable>
            </>
          ) : null}
          {mySpace?.status === 'active' ? (
            <>
              {divider}
              <SwitchRow label="Long distance" hint="Shows each other's local time and the next visit. Uses your phone's time zone, never your location." value={!!mySpace.longDistance} onChange={(v) => { void toggleDistance(v); }} />
            </>
          ) : null}
          {divider}
          <View style={[row, { paddingHorizontal: space[4], gap: space[3] }]}>
            <Text variant="bodyStrong">Appearance</Text>
            <Segmented label="Appearance" value={preference} onChange={(v) => void pickTheme(v)} options={THEMES} />
          </View>
        </Card>

        <AccountPanel header={false} />
      </View>
    </Screen>
  );
}
