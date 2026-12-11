import { ActivityIndicator, Image, View } from 'react-native';
import { Glyph } from '@/components/Glyph';
import { Text } from '@/components/Text';
import { useTheme } from '@/lib/theme';
import type { Msg } from './list';
import { clock, tileSize } from './media';
import { useSignedUrl } from './useSignedUrl';

export const TILE_WIDTH = 252;

/**
 * The photo or video inside the chat: a small still in its real shape. While it is sending it shows the picture from the phone itself;
 * once sent it shows the preview from storage. A video carries a play mark and its length.
 */
export function MediaTile({ message: m }: { message: Msg }) {
  const { c, radius } = useTheme();
  const file = m.message_attachments?.[0];
  const local = m.localMedia;
  const still = useSignedUrl(file ? (file.thumb_path ?? (m.kind === 'image' ? file.storage_path : null)) : null);
  const uri = local && m.kind === 'image' ? local.uri : still;
  const { width, height } = tileSize(file?.width ?? local?.width ?? null, file?.height ?? local?.height ?? null, TILE_WIDTH);
  const video = m.kind === 'video';
  return (
    <View style={{ width, height, borderRadius: radius.card, overflow: 'hidden', backgroundColor: c.bgSunken, borderWidth: 1, borderColor: c.borderSubtle }}>
      {uri ? <Image source={{ uri }} accessibilityIgnoresInvertColors style={{ width, height, opacity: m.local === 'sending' ? 0.6 : 1 }} resizeMode="cover" /> : null}
      {video ? (
        <>
          <View style={{ ...fill, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(23,21,28,0.62)', alignItems: 'center', justifyContent: 'center', paddingLeft: 3 }}>
              <Glyph name="play" color="#FFFFFF" size={24} />
            </View>
          </View>
          {file?.duration_ms ? (
            <View style={{ position: 'absolute', left: 8, bottom: 8, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, backgroundColor: 'rgba(23,21,28,0.62)' }}>
              <Text variant="caption" style={{ color: '#FFFFFF' }}>{clock(file.duration_ms)}</Text>
            </View>
          ) : null}
        </>
      ) : null}
      {m.local === 'sending' ? <View style={{ ...fill, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={c.textSecondary} accessibilityLabel="Sending" /></View> : null}
    </View>
  );
}

const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;
