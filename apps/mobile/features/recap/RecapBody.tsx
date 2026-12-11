import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Card } from '@/components/Card';
import { Display } from '@/components/Display';
import { Text } from '@/components/Text';
import { useTheme } from '@/lib/theme';
import { isQuiet, lines, type Recap } from './state';

/** The numbers for a stretch of days, and the memory with the most hearts. Used by the recap and the anniversary. */
export function RecapBody({ recap: r }: { recap: Recap }) {
  const router = useRouter();
  const { space } = useTheme();
  if (isQuiet(r)) return <Card padding={24} label="A quiet stretch"><Text variant="title3">A quiet stretch</Text><Text tone="textSecondary" style={{ marginTop: 4 }}>Nothing was saved or ticked off in these days.</Text></Card>;
  return (
    <>
      <Card padding={0}>
        {lines(r).map((l, n) => (
          <View key={l.key} accessible accessibilityLabel={`${l.n} ${l.text}`} style={{ flexDirection: 'row', alignItems: 'baseline', gap: space[3], padding: space[4], borderTopWidth: n === 0 ? 0 : 1, borderTopColor: 'rgba(23,21,28,0.08)' }}>
            <Display size={34} style={{ minWidth: 64 }}>{String(l.n)}</Display>
            <Text style={{ flex: 1 }}>{l.text}</Text>
          </View>
        ))}
      </Card>
      {r.top_memory_id ? (
        <Card padding={18} onPress={() => router.push({ pathname: '/memory/[id]', params: { id: r.top_memory_id as string } })} label={`The one you hearted most: ${r.top_memory_title}`} hint="Opens the memory">
          <Text variant="small" tone="textSecondary">The memory with the most hearts</Text>
          <Text variant="title3" numberOfLines={2}>{r.top_memory_title}</Text>
        </Card>
      ) : null}
    </>
  );
}
