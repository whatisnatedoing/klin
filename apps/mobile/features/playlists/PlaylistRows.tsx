import { Pressable, View } from 'react-native';
import { Card } from '@/components/Card';
import { Glyph } from '@/components/Glyph';
import { Pip } from '@/components/Pip';
import { RoundButton } from '@/components/RoundButton';
import { Text } from '@/components/Text';
import { PlanIcon } from '@/features/plan/Icons';
import { fromLine } from '@/features/songs/state';
import { useTheme } from '@/lib/theme';
import type { PlaylistRow } from './api';
import { openLabel } from './parse';
import { displayName, plainName } from './state';

/** The Playlists section of the Songs screen: one row per link, in the same paper rows with coloured plates as the songs below. */
export function PlaylistRows({ rows, me, partner, onOpen, onOpenOutside }: {
  rows: PlaylistRow[]; me: string | null; partner: string; onOpen: (p: PlaylistRow) => void; onOpenOutside: (p: PlaylistRow) => void;
}) {
  const { space, c } = useTheme();
  const plates = [c.sageFill, c.terracottaFill, c.roseFill];
  return (
    <View style={{ gap: space[2] }}>
      {rows.map((p, n) => {
        const from = fromLine({ author_id: p.added_by }, me, partner);
        const sub = [plainName(p), from].filter(Boolean).join(' · ');
        return (
          <Card key={p.id} padding={0} style={{ borderRadius: 22 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingVertical: 12, paddingLeft: 16, paddingRight: 8 }}>
              <Pressable accessibilityRole="button" accessibilityLabel={`${displayName(p)}. ${sub}. Open`} onPress={() => onOpen(p)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, minWidth: 0, minHeight: 44 }}>
                <Pip w={40} fill={plates[n % plates.length] as string} cut={10} r={12}><PlanIcon name="music" color={c.roseOnFill} size={20} /></Pip>
                <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                  <Text numberOfLines={2} style={{ fontFamily: 'DMSans_700Bold', fontSize: 16, lineHeight: 21 }}>{displayName(p)}</Text>
                  <Text variant="small" tone="textSecondary" numberOfLines={1} style={{ fontSize: 13, lineHeight: 18 }}>{sub}</Text>
                </View>
              </Pressable>
              <RoundButton label={`${openLabel(p.provider)}: ${displayName(p)}`} kind="quiet" size={44} onPress={() => onOpenOutside(p)}>{(col) => <Glyph name="arrowUpRight" color={col} size={20} />}</RoundButton>
            </View>
          </Card>
        );
      })}
    </View>
  );
}
