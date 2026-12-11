import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Card } from '@/components/Card';
import { Text } from '@/components/Text';
import { GoCircle } from '@/features/home/Tiles';
import { useTheme } from '@/lib/theme';
import { useEvents } from './hooks';
import { addDays, countdown, dayHeading, nextUp, nowTime, todayIso, whenLabel } from './schedule';

/** The next thing on the calendar, as a Home tile in terracotta (terracotta is time). Quiet when there is nothing: one line and a way to add something. */
export function NextEvent({ relationshipId }: { relationshipId: string }) {
  const router = useRouter();
  const { c } = useTheme();
  const today = todayIso();
  const q = useEvents(relationshipId, today, addDays(today, 365));
  const base = { flex: 1, height: 172, justifyContent: 'space-between' as const };

  if (q.isPending || q.isError) {
    return (
      <Card shape="tile" padding={18} style={base}>
        <Text variant="small" tone="textSecondary">{q.isError ? 'The calendar could not load.' : ' '}</Text>
      </Card>
    );
  }
  const next = nextUp(q.data ?? [], today, nowTime());
  if (!next) {
    return (
      <Card shape="tile" padding={18} onPress={() => router.push('/event/new')} label="Nothing planned yet. Plan something." style={base}>
        <Text variant="small" tone="textSecondary">Next up</Text>
        <Text variant="title3" style={{ paddingRight: 30 }}>Nothing planned</Text>
        <GoCircle />
      </Card>
    );
  }
  const day = next.on < today ? today : next.on;      // a trip already under way counts as today
  const when = `${dayHeading(day, today)}${next.event.all_day ? '' : `, ${whenLabel(next)}`}`;
  return (
    <Card shape="tile" padding={18} onPress={() => router.push({ pathname: '/event/[id]', params: { id: next.event.id, on: next.on } })}
      label={`Next: ${next.event.title}. ${when}.`} style={base}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ width: 8, height: 8, backgroundColor: c.terracottaFill }} />
        <Text variant="caption" style={{ color: c.terracottaText }}>{countdown(day, today)}</Text>
      </View>
      <View style={{ paddingRight: 36, gap: 2 }}>
        <Text variant="title3" numberOfLines={2}>{next.event.title}</Text>
        <Text variant="small" tone="textSecondary" numberOfLines={2}>{when}</Text>
      </View>
      <GoCircle />
    </Card>
  );
}
