import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Card } from '@/components/Card';
import { Display } from '@/components/Display';
import { Text } from '@/components/Text';
import { todayIso } from '@/features/calendar/schedule';
import { GoCircle } from '@/features/home/Tiles';
import { useTheme } from '@/lib/theme';
import { useMine, useShared } from './hooks';
import { MoodOrb } from './Orbs';
import { moodLabel } from './state';

/** Home: how you are today, and what your partner has shared. Quiet on purpose: it asks once and then just shows the answer. */
export function MoodTile({ relationshipId, userId, partnerName }: { relationshipId: string; userId: string; partnerName: string }) {
  const router = useRouter();
  const { c, radius } = useTheme();
  const today = todayIso();
  const mine = useMine(userId);
  const shared = useShared(relationshipId);
  if (mine.isPending) return <View style={{ flex: 1, height: 172, borderRadius: radius.tile, backgroundColor: c.bgSunken }} />;
  const me = mine.data?.find((e) => e.entry_on === today) ?? null;
  const them = shared.data?.find((e) => e.entry_on === today) ?? null;
  const title = mine.isError ? 'Mood' : me ? moodLabel(me.mood_key) : 'How are you today?';
  const sub = mine.isError ? 'Tap to try again' : them ? `${partnerName}: ${moodLabel(them.mood_key).toLowerCase()}` : '';
  return (
    <Card shape="tile" tint={c.terracottaFill} padding={18} onPress={() => router.push('/mood')} label={`Mood. ${me ? `You are feeling ${title.toLowerCase()}` : title}. ${sub}`} hint="Opens your mood check-in" style={{ flex: 1, height: 172, justifyContent: 'space-between' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {me ? <MoodOrb mood={me.mood_key} size={44} /> : <View aria-hidden style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(23,21,28,0.45)' }} />}
        {them ? <MoodOrb mood={them.mood_key} size={24} /> : null}
      </View>
      <View style={{ gap: 2, paddingRight: 30 }}>
        <Display size={22} accessibilityRole="text" numberOfLines={2} style={{ color: '#17151C' }}>{title}</Display>
        {sub ? <Text variant="small" style={{ color: '#3B2F30' }} numberOfLines={2}>{sub}</Text> : null}
      </View>
      <GoCircle />
    </Card>
  );
}
