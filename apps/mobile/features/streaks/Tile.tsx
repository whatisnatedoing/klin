import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Card } from '@/components/Card';
import { Display } from '@/components/Display';
import { Text } from '@/components/Text';
import { todayIso } from '@/features/calendar/schedule';
import { GoCircle } from '@/features/home/Tiles';
import { useSession } from '@/features/session/SessionProvider';
import { useStreak } from './hooks';
import { bigNumber, bigUnit, phaseOf, runLine, todayLine, turnLine } from './state';

/** Home: shown only when both of you have turned streaks on. It never asks anyone to; that lives in Profile. */
export function StreakTile() {
  const router = useRouter();
  const { space: mySpace } = useSession();
  const q = useStreak(mySpace?.id);
  const s = q.data;
  if (!s || phaseOf(s) !== 'running') return null;
  const today = todayIso();
  const partner = mySpace?.partnerNickname ?? mySpace?.partnerName ?? 'Your partner';
  const line = turnLine(s, partner) ?? `${runLine(s, today)} ${todayLine(s)}`;
  return (
    <Card shape="tile" padding={0} onPress={() => router.push('/streaks')} label={`Streak. ${bigNumber(s)} ${bigUnit(s)}. ${line}`} hint="Opens your streak" style={{ minHeight: 96, justifyContent: 'center' }}>
      <View style={{ padding: 18, paddingRight: 64, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Display size={44} accessibilityRole="text" style={{ minWidth: 48 }}>{bigNumber(s)}</Display>
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong">{bigUnit(s)}</Text>
          <Text variant="small" tone="textSecondary" numberOfLines={2}>{line}</Text>
        </View>
      </View>
      <GoCircle />
    </Card>
  );
}
