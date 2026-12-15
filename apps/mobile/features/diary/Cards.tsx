import { View } from 'react-native';
import { Card } from '@/components/Card';
import { Glyph, Heart } from '@/components/Glyph';
import { Text } from '@/components/Text';
import { fullDay } from '@/features/calendar/schedule';
import { useTheme } from '@/lib/theme';
import { dateBlock, excerpt, headline, type DiaryEntry } from './state';

/** The date as a small column: the day in Outfit, the month under it. */
export function DateBlock({ day }: { day: string; shared?: boolean }) {
  const d = dateBlock(day);
  return (
    <View aria-hidden style={{ width: 44, alignItems: 'center' }}>
      <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 26, lineHeight: 28, letterSpacing: -0.8 }}>{d.day}</Text>
      <Text variant="small" tone="textSecondary" style={{ fontSize: 13, lineHeight: 18 }}>{d.month}</Text>
    </View>
  );
}

/** One entry in a list. Says whose it is, whether it is shared, and whether you kept it as a favourite. Never longer than three lines. */
export function EntryCard({ entry, meId, partnerName, onPress, line }: { entry: DiaryEntry; meId: string; partnerName: string; onPress: () => void; line?: string }) {
  const { c, space } = useTheme();
  const mine = entry.author_id === meId;
  const shared = entry.visibility === 'shared';
  const who = mine ? 'You' : partnerName;
  const text = line ?? excerpt(entry);
  const state = shared ? (mine ? `Shared with ${partnerName}` : `From ${partnerName}`) : 'Only you can see this';
  return (
    <Card padding={14} onPress={onPress} label={`${fullDay(entry.entry_on)}. ${headline(entry)}. ${who}. ${shared ? (mine ? 'Shared' : `From ${partnerName}`) : 'Only you'}.${entry.favourite && mine ? ' Favourite.' : ''}`} hint="Opens the entry" style={{ paddingHorizontal: 16 }}>
      <View style={{ flexDirection: 'row', gap: space[4], alignItems: 'flex-start' }}>
        <DateBlock day={entry.entry_on} shared={shared} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontFamily: 'DMSans_700Bold', fontSize: 16, lineHeight: 21 }} numberOfLines={2}>{headline(entry)}</Text>
          {text ? <Text variant="small" tone="textSecondary" numberOfLines={2} style={{ fontSize: 14, lineHeight: 20 }}>{text}</Text> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], marginTop: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 12, backgroundColor: c.bgSunken, flexShrink: 1 }}>
              {shared ? <Heart color={c.textSecondary} size={11} /> : <Glyph name="lock" color={c.textSecondary} size={13} />}
              <Text variant="caption" tone="textSecondary" numberOfLines={1} style={{ fontFamily: 'DMSans_500Medium', flexShrink: 1 }}>{state}</Text>
            </View>
            {entry.favourite && mine ? <Heart color={c.roseText} size={13} /> : null}
          </View>
        </View>
      </View>
    </Card>
  );
}
