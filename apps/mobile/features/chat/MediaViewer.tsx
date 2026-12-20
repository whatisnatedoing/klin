import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Modal, View } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Glyph } from '@/components/Glyph';
import { RoundButton } from '@/components/RoundButton';
import { Text } from '@/components/Text';
import { dayLabel, timeLabel, type Msg } from './list';
import { saveToPhone } from './save';
import { saveText, type SaveResult } from './save-text';
import { useSignedUrl } from './useSignedUrl';

function Clip({ url }: { url: string }) {
  const player = useVideoPlayer(url, (p) => { p.loop = false; p.play(); });
  return <VideoView player={player} style={{ flex: 1 }} contentFit="contain" nativeControls accessibilityLabel="Video" />;
}

/** One photo or video, full screen on black. Opens from the chat and closes with the button or a swipe down. */
export function MediaViewer({ message: m, who, onClose, onReport }: { message: Msg | null; who: string; onClose: () => void; onReport?: () => void }) {
  const file = m?.message_attachments?.[0];
  const url = useSignedUrl(m ? file?.storage_path ?? null : null);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<SaveResult | null>(null);
  useEffect(() => { setResult(null); setSaving(false); }, [m?.id]);
  const save = async () => {
    if (!m || !url || !file || saving) return;
    setSaving(true); setResult(null);
    const r = await saveToPhone(url, m.id, file.mime_type);
    setSaving(false); setResult(r);
  };
  return (
    <Modal visible={!!m} animationType="fade" presentationStyle="fullScreen" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: '#000000' }}>
        <SafeAreaView style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 8 }}>
            <RoundButton label="Close" kind="paper" size={44} onPress={onClose}>{(col) => <Glyph name="close" color={col} size={20} />}</RoundButton>
            {m ? (
              <View style={{ flex: 1 }}>
                <Text variant="caption" style={{ color: '#FFFFFF' }}>{who}</Text>
                <Text variant="caption" style={{ color: '#B8B0B6' }}>{dayLabel(m.created_at)}, {timeLabel(m.created_at)}</Text>
              </View>
            ) : null}
            {onReport ? <RoundButton label={m?.kind === 'video' ? 'Report this video' : 'Report this photo'} kind="paper" size={44} onPress={onReport}>{(col) => <Glyph name="flag" color={col} size={20} />}</RoundButton> : null}
            <RoundButton label={m?.kind === 'video' ? 'Save video to your phone' : 'Save photo to your phone'} kind="paper" size={44} onPress={() => void save()} disabled={!url || saving}>{(col) => saving ? <ActivityIndicator color={col} /> : <Glyph name="download" color={col} size={20} />}</RoundButton>
          </View>
          {result && m ? <Text variant="small" accessibilityLiveRegion="polite" style={{ color: result === 'saved' ? '#FFFFFF' : '#F4B8C5', paddingHorizontal: 16 }}>{saveText(result, m.kind as 'image' | 'video')}</Text> : null}
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            {!url ? <ActivityIndicator color="#FFFFFF" accessibilityLabel="Loading" />
              : m?.kind === 'video' ? <Clip url={url} />
              : <Image source={{ uri: url }} accessibilityIgnoresInvertColors accessibilityLabel="Photo" style={{ width: '100%', height: '100%' }} resizeMode="contain" />}
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}
