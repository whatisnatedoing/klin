import { Linking, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { usePrefs, usePushStatus } from '@/features/notifications/hooks';
import { PREF_COPY, PREVIEW_COPY } from '@/features/notifications/prefs';
import { SwitchRow } from '@/features/notifications/Rows';
import { STATUS_LINE, UNAVAILABLE_NOTE } from '@/features/notifications/status';
import { useSession } from '@/features/session/SessionProvider';
import { useTheme } from '@/lib/theme';

export default function Notifications() {
  const router = useRouter();
  const { c, space } = useTheme();
  const { session } = useSession();
  const push = usePushStatus();
  const { prefs, loaded, failed, error, set } = usePrefs(session?.user.id);
  const s = push.status;
  const divider = <View style={{ height: 1, backgroundColor: c.borderSubtle }} />;

  return (
    <Screen footer={<Button label="Back" kind="quiet" onPress={() => (router.canGoBack() ? router.back() : router.replace('/profile'))} />}>
      <View style={{ gap: space[2] }}>
        <Text variant="title1" accessibilityRole="header">Notifications</Text>
        <Text tone="textSecondary">Klin only nudges you about the two of you: a message, something on the calendar, a memory. Nothing else.</Text>
      </View>

      {s.kind === 'unavailable' ? <Notice kind="info">{UNAVAILABLE_NOTE[s.reason]}</Notice> : null}
      {error ? <Notice>{error}</Notice> : null}
      {failed ? <Notice>Your notification settings could not load. Check your connection and open this screen again.</Notice> : null}

      <Card padding={0}>
        {s.kind === 'denied' ? (
          <View style={{ padding: space[4], gap: space[3] }}>
            <Text variant="bodyStrong">On this phone</Text>
            <Text variant="small" tone="textSecondary">{STATUS_LINE.denied} Turn them on there, then come back.</Text>
            <View style={{ alignItems: 'flex-start' }}><Button label="Open phone settings" kind="secondary" onPress={() => { void Linking.openSettings(); }} /></View>
          </View>
        ) : (
          <SwitchRow label="On this phone" hint={s.kind === 'unavailable' ? 'Not available here.' : s.kind === 'loading' ? ' ' : STATUS_LINE[s.kind]}
            value={s.kind === 'on'} disabled={push.busy || s.kind === 'loading' || s.kind === 'unavailable'} onChange={(v) => { void (v ? push.turnOn() : push.turnOff()); }} />
        )}
        {divider}
        {PREF_COPY.map((p, i) => (
          <View key={p.key}>
            {i > 0 ? divider : null}
            <SwitchRow label={p.label} hint={p.hint} value={prefs[p.key]} disabled={!loaded} onChange={(v) => { void set(p.key, v); }} />
          </View>
        ))}
      </Card>

      <Card padding={0}>
        <SwitchRow label={PREVIEW_COPY.label} hint={prefs.preview ? PREVIEW_COPY.on : PREVIEW_COPY.off} value={prefs.preview} disabled={!loaded} onChange={(v) => { void set('preview', v); }} />
      </Card>
    </Screen>
  );
}
