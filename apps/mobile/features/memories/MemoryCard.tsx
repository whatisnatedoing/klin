import { Image, Pressable, View } from 'react-native';
import type { MemoryRow } from '@klin/types';
import { CutCorner } from '@/components/Cut';
import { usePage } from '@/components/Page';
import { Rings } from '@/components/Rings';
import { Glyph, Heart } from '@/components/Glyph';
import { Scrim } from '@/components/Scrim';
import { Text } from '@/components/Text';
import { useTheme } from '@/lib/theme';
import { favouriteState, headline, mediaBadge, sortedMedia, whenAndWhere } from './list';

const INK = '#17151C';
const CREAM = '#F6EDE7';      // caption colour on the photo scrim: always light, whatever the mode, because the scrim is always dark

/**
 * One memory as a rounded photo card. `large` is the headline card of a month (272 high, 28 corners); `small` sits two to a row
 * (196 high, 24 corners). The caption sits on a dark fade; a memory with no photo gets the soft glow instead and dark text.
 */
export function MemoryCard({ memory: m, meId, urls, onPress, size = 'large' }: { memory: MemoryRow; meId: string; urls: Record<string, string>; onPress: () => void; size?: 'large' | 'small' }) {
  const { c, radius } = useTheme();
  const page = usePage();
  const media = sortedMedia(m);
  const first = media[0];
  const uri = first ? urls[first.thumb_path ?? first.storage_path] : undefined;
  const fav = favouriteState(m, meId);
  const title = headline(m);
  const where = whenAndWhere(m);
  const big = size === 'large';
  const h = big ? 272 : 196;
  const r = big ? radius.hero : radius.tile;
  const photoBadge = mediaBadge(media);
  const label = `${title}. ${where}.${photoBadge ? ` ${photoBadge}.` : ''}${fav.count ? ` ${fav.count} ${fav.count === 1 ? 'heart' : 'hearts'}.` : ''}`;
  const hasPhoto = !!first;
  const cut = big ? 40 : 30;
  // A memory with no photo is a block of colour, picked from the memory so it stays the same one every time.
  const blocks = [{ bg: c.roseFill, ink: INK, soft: '#3B2F30' }, { bg: c.sageFill, ink: INK, soft: '#2E3A2B' }, { bg: '#1E1B24', ink: CREAM, soft: 'rgba(246,237,231,0.72)' }, { bg: '#FFFFFF', ink: INK, soft: '#5A4F55' }];
  const block = blocks[[...m.id].reduce((n, ch) => n + ch.charCodeAt(0), 0) % blocks.length]!;

  const text = (ink: string, soft: string) => (
    <View style={{ flex: 1, gap: 2, paddingRight: big ? 8 : 0 }}>
      <Text style={{ color: ink, fontFamily: 'DMSans_700Bold', fontSize: big ? 22 : 17, lineHeight: big ? 28 : 22, letterSpacing: -0.2 }} numberOfLines={2}>{title}</Text>
      <Text style={{ color: soft, fontSize: big ? 14 : 13, lineHeight: big ? 20 : 16 }} numberOfLines={big ? 1 : 2}>{where}</Text>
    </View>
  );
  const heart = fav.count > 0 ? (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: c.roseFill, borderWidth: fav.mine ? 1 : 0, borderColor: c.roseOnFill }}>
      <Heart color={c.roseOnFill} size={12} />
      <Text variant="caption" style={{ color: c.roseOnFill, fontFamily: 'DMSans_700Bold' }}>{fav.count}</Text>
    </View>
  ) : null;

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ flex: 1, opacity: pressed ? 0.88 : 1 })}>
      {hasPhoto ? (
        <View style={{ height: h, borderRadius: r, borderTopRightRadius: 0, overflow: 'hidden', backgroundColor: c.bgSunken }}>
          {uri ? <Image source={{ uri }} style={{ position: 'absolute', width: '100%', height: '100%' }} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
          {first?.kind === 'video' ? (
            <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: big ? 70 : 60, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: big ? 52 : 40, height: big ? 52 : 40, borderRadius: 26, backgroundColor: 'rgba(23,21,28,0.62)', alignItems: 'center', justifyContent: 'center', paddingLeft: 3 }}><Glyph name="play" color="#FFFFFF" size={big ? 24 : 18} /></View>
            </View>
          ) : null}
          <Scrim />
          {photoBadge && big ? (
            <View style={{ position: 'absolute', top: 14, right: 14, paddingHorizontal: 12, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: c.bgRaised }}>
              <Text variant="caption">{photoBadge}</Text>
            </View>
          ) : null}
          {!big && heart ? <View style={{ position: 'absolute', top: 12, right: 12 }}>{heart}</View> : null}
          <View style={{ position: 'absolute', left: big ? 20 : 16, right: big ? 16 : 14, bottom: big ? 18 : 14, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
            {text(CREAM, CREAM)}
            {big ? heart : null}
          </View>
          <CutCorner size={cut} color={page.color} radius={r} />
        </View>
      ) : (
        <View style={{ height: h, borderRadius: r, borderTopRightRadius: 0, overflow: 'hidden', backgroundColor: block.bg, padding: big ? 20 : 16, justifyContent: 'flex-end' }}>
          <Rings color={block.ink} opacity={0.12} step={big ? 30 : 22} rings={big ? 5 : 4} />
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
            {text(block.ink, block.soft)}
            {heart}
          </View>
          {m.title && m.caption ? <Text variant="small" numberOfLines={big ? 3 : 2} style={{ marginTop: 8, color: block.soft }}>{m.caption}</Text> : null}
          <CutCorner size={cut} color={page.color} radius={r} />
        </View>
      )}
    </Pressable>
  );
}
