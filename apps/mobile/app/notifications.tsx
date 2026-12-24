import { Linking, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Band } from '@/components/Band';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { usePrefs, usePushStatus } from '@/features/notifications/hooks';
import { PREF_COPY, PREVIEW_COPY, quietLine, stepMinutes, timeLabel } from '@/features/notifications/prefs';
import { SwitchRow, TimeStepper } from '@/features/notifications/Rows';
import { STATUS_LINE, UNAVAILABLE_NOTE } from '@/features/notifications/status';
import { useSession } from '@/features/session/SessionProvider';
import { useTheme } from '@/lib/theme';

export default function Notifications() {
  const router = useRouter();
  const { space } = useTheme();
  const { session } = useSession();
  const push = usePushStatus();
  const { prefs, quiet, loaded, failed, error, set, setQuiet } = usePrefs(session?.user.id);
  const s = push.status;

  const back = () => (router.canGoBack() ? router.back() : router.replace('/profile'));

  return (
    <Screen band={<Band title="Notifications" lead="Quiet by default." onBack={back} />}>
      <Text tone="textSecondary">Klin only nudges you about the two of you: a message, something on the calendar, a memory. Nothing else.</Text>

      {s.kind === 'unavailable' ? <Notice kind="info">{UNAVAILABLE_NOTE[s.reason]}</Notice> : null}
      {error ? <Notice>{error}</Notice> : null}
      {failed ? <Notice>Your notification settings could not load. Check your connection and open this screen again.</Notice> : null}

      <View style={{ gap: space[2] }}>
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
        </Card>
        {PREF_COPY.map((p) => (
          <Card key={p.key} padding={0}>
            <SwitchRow label={p.label} hint={p.hint} value={prefs[p.key]} disabled={!loaded} onChange={(v) => { void set(p.key, v); }} />
          </Card>
        ))}
        <Card padding={0}>
          <SwitchRow label={PREVIEW_COPY.label} hint={prefs.preview ? PREVIEW_COPY.on : PREVIEW_COPY.off} value={prefs.preview} disabled={!loaded} onChange={(v) => { void set('preview', v); }} />
        </Card>
        <Card padding={0}>
          <SwitchRow label="Quiet hours" hint={quietLine(quiet)} value={quiet.on} disabled={!loaded} onChange={(v) => { void setQuiet({ on: v }); }} />
          {quiet.on ? (
            <View style={{ paddingBottom: space[2] }}>
              <TimeStepper label="From" minutes={quiet.from} text={timeLabel(quiet.from)} disabled={!loaded} onStep={(d) => { void setQuiet({ from: stepMinutes(quiet.from, d) }); }} />
              <TimeStepper label="Until" minutes={quiet.to} text={timeLabel(quiet.to)} disabled={!loaded} onStep={(d) => { void setQuiet({ to: stepMinutes(quiet.to, d) }); }} />
              <Text variant="small" tone="textSecondary" style={{ paddingHorizontal: space[4] }}>Follows this phone’s clock, wherever you are. Your partner’s hours are their own, and you never see them.</Text>
            </View>
          ) : null}
        </Card>
      </View>
    </Screen>
  );
}
