import { useEffect } from 'react';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useVoice } from './voice-store';

/** Plays whatever voice note the chat has asked for. Renders nothing; one lives on the chat screen. */
export function VoiceHost() {
  const { id, url, playing, set, stop } = useVoice();
  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);

  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false });
  }, []);

  useEffect(() => {
    if (!url) { player.pause(); return; }
    player.replace({ uri: url });
    player.play();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, url]);

  useEffect(() => { if (id) { if (playing) player.play(); else player.pause(); } }, [playing, id, player]);

  useEffect(() => {
    if (!id) return;
    set({ positionMs: Math.round(status.currentTime * 1000) });
    if (status.duration > 0) set({ durationMs: Math.round(status.duration * 1000) });
    if (status.didJustFinish) stop();
  }, [status.currentTime, status.duration, status.didJustFinish, id, set, stop]);

  useEffect(() => () => stop(), [stop]);
  return null;
}
