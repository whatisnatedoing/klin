import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Card } from '@/components/Card';
import { Glyph } from '@/components/Glyph';
import { Pip } from '@/components/Pip';
import { Text } from '@/components/Text';
import { todayIso } from '@/features/calendar/schedule';
import { useTheme } from '@/lib/theme';
import { useEntries } from './hooks';
import { lastWritten } from './state';

/**
 * Home: the diary, as a door. It never shows what is written, not even a title: a phone on a table can be read by anyone beside it.
 * It says when you last wrote and how many entries your partner has shared with you.
 */
export function DiaryTile({ userId, partnerName }: { userId: string; partnerName: string }) {
  const router = useRouter();
  const { c, radius, dark } = useTheme();
  const q = useEntries(true);
  if (q.isPending) return <View style={{ flex: 1, height: 140, borderRadius: 26, borderTopRightRadius: 0, backgroundColor: c.bgSunken }} />;
  const rows = q.data ?? [];
  const sharedWithMe = rows.filter((e) => e.visibility === 'shared' && e.author_id !== userId).length;
  const sub = q.isError ? 'Open the diary to try again.' : lastWritten(rows, userId, todayIso());
  return (
    <Card shape="tile" tint={dark ? '#1E1B24' : undefined} padding={18} onPress={() => router.push('/diary')} label={`Diary. ${sub}${sharedWithMe ? ` ${partnerName} has shared ${sharedWithMe} ${sharedWithMe === 1 ? 'entry' : 'entries'} with you.` : ''}`} hint="Opens the diary" style={{ flex: 1, height: 140, justifyContent: 'space-between' }}>
      <View aria-hidden style={{ alignItems: 'flex-start' }}>
        <Pip w={36} fill={c.terracottaFill} cut={12} r={10}><Glyph name="pencil" color={c.terracottaOnFill} size={18} /></Pip>
      </View>
      <View style={{ gap: 2 }}>
        <Text accessibilityRole="text" style={{ color: dark ? '#F6EDE7' : c.textPrimary, fontFamily: 'DMSans_700Bold', fontSize: 17, lineHeight: 20 }}>Diary</Text>
        <Text variant="small" style={{ color: dark ? '#D9D0D3' : c.textSecondary }} numberOfLines={2}>{sub}</Text>
        {sharedWithMe ? <Text variant="caption" style={{ color: dark ? c.roseFill : c.roseText }} numberOfLines={1}>{partnerName} shared {sharedWithMe}</Text> : null}
      </View>
    </Card>
  );
}
