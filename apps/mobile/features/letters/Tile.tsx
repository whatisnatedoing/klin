import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Card } from '@/components/Card';
import { Cell } from '@/components/Cell';
import { Display } from '@/components/Display';
import { Text } from '@/components/Text';
import { GoCircle } from '@/features/home/Tiles';
import { useTheme } from '@/lib/theme';
import { Envelope } from './Cards';
import { useLetters, useMarks } from './hooks';
import { newestUnread, unreadCount } from './state';
import { useWashes } from './washes';

/**
 * Home: letters. Quiet until one arrives; then it says so, with no words from the letter, and opens it. It never says how many you have sent
 * or whether yours were opened.
 */
export function LettersTile({ userId, partnerName }: { userId: string; partnerName: string }) {
  const router = useRouter();
  const { c, radius } = useTheme();
  const letters = useLetters(true);
  const marks = useMarks(true);
  const wash = useWashes();
  if (letters.isPending || marks.isPending) return <View style={{ height: 96, borderRadius: radius.tile, backgroundColor: c.bgSunken }} />;
  const now = new Date();
  const rows = letters.data ?? [];
  const mk = marks.data ?? [];
  const waiting = unreadCount(rows, mk, userId, now);
  const next = newestUnread(rows, mk, userId, now);
  const title = letters.isError ? 'Letters' : waiting > 0 ? (waiting === 1 ? `A letter from ${partnerName} is waiting` : `${waiting} letters from ${partnerName} are waiting`) : 'Letters';
  const sub = letters.isError ? 'Tap to try again' : '';
  const go = () => (next && waiting === 1 ? router.push({ pathname: '/letters/[id]', params: { id: next.id } }) : router.push('/letters'));
  const body = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, padding: 18, paddingRight: 64 }}>
        <Envelope state={waiting > 0 ? 'new' : 'opened'} />
        <View style={{ flex: 1, gap: 2 }}>
          <Display size={22} accessibilityRole="text" numberOfLines={2}>{title}</Display>
          {sub ? <Text variant="small" tone="textSecondary" numberOfLines={2}>{sub}</Text> : null}
        </View>
      </View>
      <GoCircle />
    </>
  );
  // Quiet is plain paper. Only a letter that has arrived makes the tile glow.
  if (waiting > 0) {
    return <Cell fill={wash.fill} washes={wash.washes} ring={false} cut={30} radius={26} padding={0} onPress={go} label={`${title}. ${sub}`} hint="Opens letters" style={{ minHeight: 96, justifyContent: 'center' }}>{body}</Cell>;
  }
  return <Card shape="tile" padding={0} onPress={go} label={`${title}. ${sub}`} hint="Opens letters" style={{ minHeight: 96, justifyContent: 'center' }}>{body}</Card>;
}
