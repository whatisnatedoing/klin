import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Cell } from '@/components/Cell';
import { Rings } from '@/components/Rings';
import { Display } from '@/components/Display';
import { Text } from '@/components/Text';
import { GoCircle } from '@/features/home/Tiles';
import { useTheme } from '@/lib/theme';
import { useItems } from './hooks';
import { Meter } from './Parts';
import { progress } from './state';

/** Home: the door to everything you plan together, with how far along the bucket list is. */
export function PlanTile() {
  const router = useRouter();
  const { c, radius, space } = useTheme();
  const q = useItems(true);
  if (q.isPending) return <View style={{ height: 112, borderRadius: 26, borderTopRightRadius: 0, backgroundColor: c.bgSunken }} />;
  const p = progress(q.data ?? []);
  const sub = q.isError ? 'Tap to try again' : null;
  return (
    <Cell fill={c.sageFill} ring={false} cut={30} radius={26} padding={0} onPress={() => router.push('/plan')} label={`Plan together. ${q.isError ? 'Open to try again.' : `Bucket list: ${p.line}`}`} hint="Opens the things you plan together" style={{ minHeight: 112, justifyContent: 'center' }}>
      <Rings color="#17151C" opacity={0.12} step={24} />
      <View style={{ padding: 18, paddingRight: 64, gap: space[3] }}>
        <Display size={24} accessibilityRole="text" style={{ color: '#17151C' }}>Plan together</Display>
        {sub ? <Text variant="small" style={{ color: '#2C2A2E' }}>{sub}</Text> : p.total > 0 ? <Meter done={p.done} total={p.total} line={p.line} onGlow /> : null}
      </View>
      <GoCircle />
    </Cell>
  );
}
