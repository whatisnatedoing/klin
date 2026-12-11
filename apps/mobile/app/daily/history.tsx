import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Display } from '@/components/Display';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { fullDay } from '@/features/calendar/schedule';
import { useHistory } from '@/features/daily/hooks';
import { useSession } from '@/features/session/SessionProvider';
import { useTheme } from '@/lib/theme';

export default function DailyHistory() {
  const router = useRouter();
  const { c, space } = useTheme();
  const { space: mySpace, session, profile } = useSession();
  const q = useHistory(session?.user.id);
  const [open, setOpen] = useState<string | null>(null);
  const partner = mySpace?.partnerNickname || mySpace?.partnerName || 'Your partner';
  const me = profile?.first_name ?? 'You';
  const back = () => (router.canGoBack() ? router.back() : router.replace('/daily'));

  return (
    <Screen footer={<Button label="Back" kind="quiet" onPress={back} />}>
      <View style={{ gap: space[2] }}>
        <Display size={44}>Past questions</Display>
        <Text tone="textSecondary">Every question you have answered, with both of your answers.</Text>
      </View>
      {q.isError ? <Notice>Past questions could not load. Check your connection and open this again.</Notice> : null}
      {q.data && q.data.length === 0 ? (
        <Card><Text variant="title3">Nothing here yet</Text><Text variant="small" tone="textSecondary">Your first answered question will appear here tomorrow.</Text></Card>
      ) : null}
      {q.data?.map((h) => {
        const expanded = open === h.id;
        return (
          <Pressable key={h.id} accessibilityRole="button" accessibilityState={{ expanded }} accessibilityLabel={`${fullDay(h.on)}. ${h.body}`} onPress={() => setOpen(expanded ? null : h.id)}>
            <Card padding={18} style={{ gap: space[3] }}>
              <Text variant="caption" tone="textSecondary">{fullDay(h.on)}</Text>
              <Display size={24} accessibilityRole="text">{h.body}</Display>
              <View style={{ gap: space[3], marginTop: space[1] }}>
                <View style={{ gap: 2 }}>
                  <Text variant="caption" tone="roseText">{me}</Text>
                  <Text numberOfLines={expanded ? undefined : 2}>{h.mine}</Text>
                </View>
                <View style={{ height: 1, backgroundColor: c.borderSubtle }} />
                <View style={{ gap: 2 }}>
                  <Text variant="caption" tone="textSecondary">{partner}</Text>
                  {h.theirs ? <Text numberOfLines={expanded ? undefined : 2}>{h.theirs}</Text> : <Text tone="textTertiary">Did not answer</Text>}
                </View>
              </View>
            </Card>
          </Pressable>
        );
      })}
    </Screen>
  );
}
