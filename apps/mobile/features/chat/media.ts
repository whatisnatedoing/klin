// Everything about photos and videos in the chat that needs no phone to work out. Pure, so every rule has a test.
import { MEDIA_MAX_BYTES, VIDEO_MAX_SECONDS, type MessageKind } from '@klin/types';

export type MediaKind = 'image' | 'video';
export const isMediaKind = (k: MessageKind): k is MediaKind => k === 'image' || k === 'video';

/** What the person picked, before anything is shrunk or sent. */
export type Picked = { kind: MediaKind; uri: string; width: number; height: number; durationMs: number | null; mime: string; sizeBytes: number | null };

/** The photo shown in the bubble while it sends, from the phone itself. */
export type LocalMedia = { uri: string; kind: MediaKind; width: number; height: number };

export type Problem = 'camera_denied' | 'too_big' | 'too_long' | 'unreadable';
export function problemText(p: Problem): string {
  switch (p) {
    case 'camera_denied': return 'Klin needs the camera to take a photo. You can allow it in your phone settings, or choose one from your library instead.';
    case 'too_big': return 'That file is over 50 MB. Try a shorter video or a smaller photo.';
    case 'too_long': return `Videos can be up to ${VIDEO_MAX_SECONDS} seconds. Trim it and try again.`;
    case 'unreadable': return 'That file could not be read. Try another one.';
  }
}

export class MediaProblem extends Error {
  constructor(public reason: Problem) { super(reason); }
}

/** A problem with a picked file that can be seen before anything is uploaded, or null when it is fine to send. */
export function checkPicked(p: Pick<Picked, 'kind' | 'durationMs' | 'sizeBytes'>): Problem | null {
  if (p.sizeBytes !== null && p.sizeBytes > MEDIA_MAX_BYTES) return 'too_big';
  // A little room over the minute, because pickers round up.
  if (p.kind === 'video' && p.durationMs !== null && p.durationMs > VIDEO_MAX_SECONDS * 1000 + 500) return 'too_long';
  return null;
}

/** Videos reach the database as mp4 or quicktime, whatever the picker called them. */
export function videoMime(mime: string | null | undefined, uri: string): 'video/mp4' | 'video/quicktime' {
  if (mime === 'video/quicktime' || /\.(mov|qt)(\?|$)/i.test(uri)) return 'video/quicktime';
  return 'video/mp4';
}

/** Where a photo or video lives: the person's own folder in this couple's space, named by the message so a retry lands on the same file. */
export function mediaPaths(relationshipId: string, userId: string, messageId: string, kind: MediaKind, mime: string) {
  const base = `${relationshipId}/${userId}/${messageId}`;
  const ext = kind === 'image' ? 'jpg' : mime === 'video/quicktime' ? 'mov' : 'mp4';
  return { file: `${base}.${ext}`, thumb: `${base}-t.jpg` };
}

/** The size of the picture in the chat: the real shape, held between a tall portrait and a wide landscape so nothing gets huge or sliver-thin. */
export function tileSize(width: number | null, height: number | null, maxWidth: number): { width: number; height: number } {
  const ratio = width && height ? Math.min(1.6, Math.max(0.62, width / height)) : 0.75;
  const w = ratio >= 1 ? maxWidth : Math.round(maxWidth * Math.max(0.7, ratio + 0.15));
  return { width: w, height: Math.round(w / ratio) };
}

/** 0:07, 1:00. */
export function clock(ms: number | null | undefined): string {
  const s = Math.max(0, Math.round((ms ?? 0) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export const mediaWord = (k: MediaKind) => (k === 'image' ? 'Photo' : 'Video');
