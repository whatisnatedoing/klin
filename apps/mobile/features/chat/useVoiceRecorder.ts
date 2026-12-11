import { useCallback, useRef, useState } from 'react';
import { File } from 'expo-file-system';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { voiceProblem, VOICE_MAX_MS, type VoiceProblem } from './voice';

export type Recorded = { uri: string; durationMs: number; sizeBytes: number };

// Speech does not need music quality: mono at 64 kbit/s is clear and about half a megabyte a minute.
const SPEECH = { ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, sampleRate: 22050, bitRate: 64000 };

/** Records a voice note. `start` asks for the microphone the first time; `finish` returns the file or what is wrong with it; `cancel` throws it away. */
export function useVoiceRecorder() {
  const recorder = useAudioRecorder(SPEECH);
  const state = useAudioRecorderState(recorder, 250);
  const [active, setActive] = useState(false);
  const busy = useRef(false);

  const start = useCallback(async (): Promise<VoiceProblem | null> => {
    if (busy.current) return null;
    busy.current = true;
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) return 'mic_denied';
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setActive(true);
      return null;
    } catch { return 'unreadable'; } finally { busy.current = false; }
  }, [recorder]);

  const end = useCallback(async () => {
    setActive(false);
    try { await recorder.stop(); } catch { /* already stopped */ }
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
  }, [recorder]);

  const finish = useCallback(async (): Promise<{ recorded: Recorded } | { problem: VoiceProblem }> => {
    const ms = Math.min(state.durationMillis, VOICE_MAX_MS);
    await end();
    const uri = recorder.uri;
    if (!uri) return { problem: 'unreadable' };
    let size: number | null = null;
    try { size = new File(uri).size; } catch { size = null; }
    const problem = voiceProblem(ms, size);
    if (problem) return { problem };
    return { recorded: { uri, durationMs: ms, sizeBytes: size ?? 0 } };
  }, [end, recorder, state.durationMillis]);

  const cancel = useCallback(async () => { await end(); }, [end]);

  return { active, elapsedMs: active ? state.durationMillis : 0, start, finish, cancel };
}
