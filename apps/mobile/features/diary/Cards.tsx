import { View } from 'react-native';
import { Card } from '@/components/Card';
import { Glyph, Heart } from '@/components/Glyph';
import { Pip } from '@/components/Pip';
import { Text } from '@/components/Text';
import { fullDay } from '@/features/calendar/schedule';
import { useTheme } from '@/lib/theme';
import { dateBlock, excerpt, headline, type DiaryEntry } from './state';

/** The date, set in a small cell like the corner of a page. A rose cell when the page is shared, plain when only the writer can see it. */
export function DateBlock({ day, shared }: { day: string; shared: boolean }) {
  const { c } = useTheme();
  const d = dateBlock(day);
  const ink = shared ? c.roseOnFill : c.textPrimary;
  return (
    <View aria-hidden>
      <Pip w={56} h={64} fill={shared ? c.roseFill : c.bgSunken} cut={18} r={12}>
        <Text variant="title1" style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 28, lineHeight: 30, color: ink }}>{d.day}</Text>
        <Text variant="caption" style={{ color: shared ? c.roseOnFill : c.textSecondary }}>{d.month}</Text>
      </Pip>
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
  const state = shared ? (mine ? 'Shared' : `From ${partnerName}`) : 'Only you';
  return (
    <Card padding={14} onPress={onPress} label={`${fullDay(entry.entry_on)}. ${headline(entry)}. ${who}. ${state}.${entry.favourite && mine ? ' Favourite.' : ''}`} hint="Opens the entry">
      <View style={{ flexDirection: 'row', gap: space[4] }}>
        <DateBlock day={entry.entry_on} shared={shared} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="bodyStrong" numberOfLines={2}>{headline(entry)}</Text>
          {text ? <Text variant="small" tone="textSecondary" numberOfLines={2}>{text}</Text> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], marginTop: 2 }}>
            {!shared ? <Glyph name="lock" color={c.textTertiary} size={14} /> : null}
            <Text variant="caption" tone="textTertiary">{state}</Text>
            {entry.favourite && mine ? <Heart color={c.roseText} size={13} /> : null}
          </View>
        </View>
      </View>
    </Card>
  );
}
