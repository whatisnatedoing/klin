import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Glyph } from '@/components/Glyph';
import { Text } from '@/components/Text';
import { clock } from '../chat/media';

function Player({ url }: { url: string }) {
  const player = useVideoPlayer(url, (p) => { p.loop = false; p.play(); });
  return <VideoView player={player} style={{ flex: 1 }} contentFit="contain" nativeControls accessibilityLabel="Video" />;
}

/** A video in a memory: its still with a play mark and its length, and it plays here when tapped. Nothing loads until then. */
export function VideoPage({ url, still, durationMs, label }: { url: string | undefined; still: string | undefined; durationMs: number | null; label: string }) {
  const [playing, setPlaying] = useState(false);
  if (playing && url) return <View style={{ flex: 1, backgroundColor: '#000000' }}><Player url={url} /></View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}. Plays it.`} disabled={!url} onPress={() => setPlaying(true)} style={{ flex: 1 }}>
      {still ? <Image source={{ uri: still }} style={{ position: 'absolute', width: '100%', height: '100%' }} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: 'rgba(23,21,28,0.62)', alignItems: 'center', justifyContent: 'center', paddingLeft: 4 }}>
          <Glyph name="play" color="#FFFFFF" size={28} />
        </View>
      </View>
      <View style={{ position: 'absolute', right: 10, bottom: 10, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, backgroundColor: 'rgba(23,21,28,0.62)' }}>
        <Text variant="caption" style={{ color: '#FFFFFF' }}>{clock(durationMs)}</Text>
      </View>
    </Pressable>
  );
}
