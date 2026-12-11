import { useEffect, useState } from 'react';
import type { Participant, Room } from 'livekit-client';

// Event names are LiveKit's own strings. They are written out here so nothing from livekit-client is imported until a call is joined.
const EVENTS = ['trackSubscribed', 'trackUnsubscribed', 'trackMuted', 'trackUnmuted', 'localTrackPublished', 'localTrackUnpublished', 'participantConnected', 'participantDisconnected', 'disconnected'] as const;

export type CameraRef = { participant: Participant; publication: unknown; source: 'camera' };

/** What the call screen needs from a room: whether the other person is there and the two camera pictures. Re-renders when any of it changes. */
export function useRoomView(room: Room | null) {
  const [, bump] = useState(0);
  useEffect(() => {
    if (!room) return;
    const refresh = () => bump((n) => n + 1);
    const bus = room as unknown as { on(e: string, f: () => void): void; off(e: string, f: () => void): void };
    for (const e of EVENTS) bus.on(e, refresh);
    return () => { for (const e of EVENTS) bus.off(e, refresh); };
  }, [room]);
  if (!room) return { remoteHere: false, remoteCamera: undefined, localCamera: undefined, micOn: false, cameraOn: false };
  const remote = [...room.remoteParticipants.values()][0];
  const camOf = (p: Participant | undefined): CameraRef | undefined => {
    const pub = p?.getTrackPublication('camera' as never);
    return p && pub?.track && !pub.isMuted ? { participant: p, publication: pub, source: 'camera' } : undefined;
  };
  return {
    remoteHere: !!remote,
    remoteCamera: camOf(remote),
    localCamera: camOf(room.localParticipant),
    micOn: room.localParticipant.isMicrophoneEnabled,
    cameraOn: room.localParticipant.isCameraEnabled,
  };
}
