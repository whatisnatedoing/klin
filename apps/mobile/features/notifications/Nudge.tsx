import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Text } from '@/components/Text';
import { useTheme } from '@/lib/theme';
import { dismissNudge, nudgeDismissed } from './device';
import { usePushStatus } from './hooks';

/** On Home, once, for someone whose phone has never been asked: one plain question. Not now means it does not come back; Profile still has it. */
export function NotificationsNudge({ partnerName }: { partnerName: string }) {
  const { space } = useTheme();
  const push = usePushStatus();
  const [dismissed, setDismissed] = useState(true);       // hidden until we know
  useEffect(() => { void nudgeDismissed().then(setDismissed); }, []);
  if (dismissed || push.status.kind !== 'undetermined') return null;
  return (
    <Card padding={18}>
      <View style={{ gap: space[3] }}>
        <Text variant="title3">Want to know when {partnerName} writes?</Text>
        <Text variant="small" tone="textSecondary">Klin can tell you about messages, calendar reminders and new memories. By default it only says who it is from, never what it says. Your phone will ask you to confirm.</Text>
        <View style={{ flexDirection: 'row', gap: space[3], flexWrap: 'wrap' }}>
          <Button label="Turn on" onPress={() => { void push.turnOn(); }} busy={push.busy} />
          <Button label="Not now" kind="quiet" onPress={() => { void dismissNudge(); setDismissed(true); }} disabled={push.busy} />
        </View>
      </View>
    </Card>
  );
}
