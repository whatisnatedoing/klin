// Everything about voice notes that needs no phone to work out. Pure, so every rule has a test.
import { clock } from './media';

export const VOICE_MAX_MS = 5 * 60 * 1000;
export const VOICE_MIN_MS = 1000;
export const VOICE_MAX_BYTES = 20 * 1024 * 1024;
export const VOICE_MIME = 'audio/mp4';

export type VoiceProblem = 'too_short' | 'too_long' | 'too_big' | 'unreadable' | 'mic_denied';

export function voiceProblemText(p: VoiceProblem): string {
  switch (p) {
    case 'too_short': return 'That was too short to send. Hold the thought a little longer.';
    case 'too_long': return 'Voice notes can be up to five minutes.';
    case 'too_big': return 'That recording is too large to send.';
    case 'unreadable': return 'The recording could not be read. Try again.';
    case 'mic_denied': return 'Klin needs the microphone to record. You can allow it in your phone settings.';
  }
}

/** A problem with a finished recording, or null when it is fine to send. A little room over five minutes, because recorders round up. */
export function voiceProblem(durationMs: number, sizeBytes: number | null): VoiceProblem | null {
  if (!Number.isFinite(durationMs) || durationMs < VOICE_MIN_MS) return 'too_short';
  if (durationMs > VOICE_MAX_MS + 500) return 'too_long';
  if (sizeBytes !== null && sizeBytes > VOICE_MAX_BYTES) return 'too_big';
  return null;
}

/** Where a recording is stored: the same private folder layout as the chat's photos, one file per message. */
export function voicePath(relationshipId: string, userId: string, messageId: string): string {
  return `${relationshipId}/${userId}/${messageId}.m4a`;
}

/** How far through a recording playback is, from 0 to 1. */
export function fraction(positionMs: number, durationMs: number | null | undefined): number {
  if (!durationMs || durationMs <= 0 || !Number.isFinite(positionMs)) return 0;
  return Math.min(1, Math.max(0, positionMs / durationMs));
}

/** The time shown on a voice note: what is left while it plays, its length otherwise. */
export function voiceClock(playing: boolean, positionMs: number, durationMs: number | null | undefined): string {
  if (!playing) return clock(durationMs);
  return clock(Math.max(0, (durationMs ?? 0) - positionMs));
}

/** The last half minute of a recording, when the timer should say so. */
export function nearLimit(elapsedMs: number): boolean {
  return elapsedMs >= VOICE_MAX_MS - 30_000;
}

export function voiceLabel(who: string, time: string, durationMs: number | null | undefined): string {
  return `${who}, ${time}: voice note, ${clock(durationMs)}`;
}
