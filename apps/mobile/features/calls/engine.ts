// The audio and video itself, through LiveKit. Everything here is loaded only when a call is joined, because the native
// code it needs is not in Expo Go. In Expo Go `callsSupported()` is false and nothing in this file ever runs.
import { PermissionsAndroid, Platform } from 'react-native';
import { inExpoGo } from '@/lib/native';
import type { LocalVideoTrack, Participant, Room, TrackPublication } from 'livekit-client';

export const callsSupported = (): boolean => !inExpoGo();

type Kit = { rn: typeof import('@livekit/react-native'); lk: typeof import('livekit-client') };
let kit: Promise<Kit> | null = null;
const load = (): Promise<Kit> => (kit ??= (async () => {
  const rn = await import('@livekit/react-native');
  rn.registerGlobals();
  const lk = await import('livekit-client');
  return { rn, lk };
})());

/** Android asks for the microphone and camera itself; iOS asks the first time they are used. */
async function allowed(video: boolean): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  const wanted = [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, ...(video ? [PermissionsAndroid.PERMISSIONS.CAMERA] : [])];
  const got = await PermissionsAndroid.requestMultiple(wanted);
  return wanted.every((p) => got[p] === PermissionsAndroid.RESULTS.GRANTED);
}

export type Joined = {
  room: Room;
  setMic: (on: boolean) => Promise<void>;
  setCamera: (on: boolean) => Promise<void>;
  flip: () => Promise<void>;
  setSpeaker: (on: boolean) => Promise<void>;
  leave: () => Promise<void>;
};

export async function joinRoom(a: { url: string; token: string; video: boolean }): Promise<Joined | { error: 'permission' | 'failed' }> {
  try {
    if (!(await allowed(a.video))) return { error: 'permission' };
    const { rn, lk } = await load();
    await rn.AudioSession.configureAudio({
      android: { preferredOutputList: ['bluetooth', 'headset', a.video ? 'speaker' : 'earpiece'], audioTypeOptions: rn.AndroidAudioTypePresets.communication },
      ios: { defaultOutput: a.video ? 'speaker' : 'earpiece' },
    });
    await rn.AudioSession.startAudioSession();
    const room = new lk.Room({ adaptiveStream: true, dynacast: true });
    await room.connect(a.url, a.token);
    await room.localParticipant.setMicrophoneEnabled(true);
    if (a.video) await room.localParticipant.setCameraEnabled(true);
    let facing: 'user' | 'environment' = 'user';
    return {
      room,
      setMic: async (on) => { await room.localParticipant.setMicrophoneEnabled(on); },
      setCamera: async (on) => { await room.localParticipant.setCameraEnabled(on); },
      flip: async () => {
        const pub = room.localParticipant.getTrackPublication(lk.Track.Source.Camera);
        const track = pub?.videoTrack as LocalVideoTrack | undefined;
        if (!track) return;
        facing = facing === 'user' ? 'environment' : 'user';
        await track.restartTrack({ facingMode: facing });
      },
      setSpeaker: async (on) => { await rn.AudioSession.selectAudioOutput(Platform.OS === 'ios' ? (on ? 'force_speaker' : 'default') : on ? 'speaker' : 'earpiece'); },
      leave: async () => {
        try { await room.disconnect(); } finally { await rn.AudioSession.stopAudioSession(); }
      },
    };
  } catch {
    return { error: 'failed' };
  }
}

export type CameraRef = { participant: Participant; publication: TrackPublication; source: 'camera' };
export { load as loadKit };
