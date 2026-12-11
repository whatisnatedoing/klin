import { useRouter } from 'expo-router';
import { Card } from '@/components/Card';
import { Text } from '@/components/Text';
import { useTheme } from '@/lib/theme';
import { todayIso } from '../calendar/schedule';
import { GoCircle } from '../home/Tiles';
import { anniversaryLine, anniversaryOf, showOnHome } from './state';

/** Home: only in the week before your anniversary, and on the day. The rest of the year it stays out of the way. */
export function AnniversaryTile({ startedOn }: { startedOn: string | null | undefined }) {
  const router = useRouter();
  const { c } = useTheme();
  const a = anniversaryOf(startedOn, todayIso());
  if (!showOnHome(a)) return null;
  const { title, body } = anniversaryLine(a);
  return (
    <Card shape="tile" tint={c.roseFill} padding={0} onPress={() => router.push('/anniversary')} label={`${title}. ${body}`} hint="Opens your anniversary" style={{ minHeight: 96, justifyContent: 'center' }}>
      <Text variant="title3" accessibilityRole="text" style={{ padding: 18, paddingRight: 64 }}>{title}</Text>
      <GoCircle />
    </Card>
  );
}
