import { describe, expect, it } from 'vitest';
import { saveText, tempName } from '../features/chat/save-text';
import { checkPicked, clock, isMediaKind, mediaPaths, tileSize, videoMime, mediaWord } from '../features/chat/media';

describe('what can be sent', () => {
  it('lets a normal photo and a short video through', () => {
    expect(checkPicked({ kind: 'image', durationMs: null, sizeBytes: 4_000_000 })).toBeNull();
    expect(checkPicked({ kind: 'video', durationMs: 20_000, sizeBytes: 30_000_000 })).toBeNull();
  });
  it('refuses anything over fifty megabytes', () => {
    expect(checkPicked({ kind: 'video', durationMs: 10_000, sizeBytes: 60 * 1024 * 1024 })).toBe('too_big');
  });
  it('allows a video of a minute, with a little room, and refuses longer', () => {
    expect(checkPicked({ kind: 'video', durationMs: 60_000, sizeBytes: 1000 })).toBeNull();
    expect(checkPicked({ kind: 'video', durationMs: 60_400, sizeBytes: 1000 })).toBeNull();
    expect(checkPicked({ kind: 'video', durationMs: 61_000, sizeBytes: 1000 })).toBe('too_long');
  });
  it('does not guess when the phone does not say how big or long', () => {
    expect(checkPicked({ kind: 'video', durationMs: null, sizeBytes: null })).toBeNull();
  });
  it('only treats photos and videos as media', () => {
    expect(isMediaKind('image')).toBe(true);
    expect(isMediaKind('video')).toBe(true);
    expect(isMediaKind('text')).toBe(false);
    expect(isMediaKind('voice')).toBe(false);
  });
});

describe('where files go', () => {
  it('names the file after the message, in your own folder, so a retry reuses it', () => {
    expect(mediaPaths('r1', 'u1', 'm1', 'image', 'image/jpeg')).toEqual({ file: 'r1/u1/m1.jpg', thumb: 'r1/u1/m1-t.jpg' });
    expect(mediaPaths('r1', 'u1', 'm1', 'video', 'video/mp4').file).toBe('r1/u1/m1.mp4');
    expect(mediaPaths('r1', 'u1', 'm1', 'video', 'video/quicktime').file).toBe('r1/u1/m1.mov');
  });
  it('sends a phone recording as quicktime and everything else as mp4', () => {
    expect(videoMime(null, 'file:///x/IMG_1.MOV')).toBe('video/quicktime');
    expect(videoMime('video/quicktime', 'file:///x/a')).toBe('video/quicktime');
    expect(videoMime('video/mp4', 'file:///x/a.mp4')).toBe('video/mp4');
    expect(videoMime(undefined, 'file:///x/a')).toBe('video/mp4');
  });
});

describe('how it looks in the chat', () => {
  it('keeps the real shape between a tall portrait and a wide landscape', () => {
    const wide = tileSize(4000, 1000, 260);
    expect(wide.width).toBe(260);
    expect(wide.height).toBe(Math.round(260 / 1.6));
    const tall = tileSize(1000, 4000, 260);
    expect(tall.height / tall.width).toBeCloseTo(1 / 0.62, 1);
    expect(tall.width).toBeLessThan(260);
  });
  it('falls back to a gentle portrait when the size is not known', () => {
    const t = tileSize(null, null, 260);
    expect(t.height).toBeGreaterThan(t.width);
  });
  it('writes a duration like a clock', () => {
    expect(clock(7_000)).toBe('0:07');
    expect(clock(60_000)).toBe('1:00');
    expect(clock(null)).toBe('0:00');
  });
  it('names the two kinds', () => {
    expect(mediaWord('image')).toBe('Photo');
    expect(mediaWord('video')).toBe('Video');
  });
});

describe('saving to the phone', () => {
  it('names the temporary copy after the message and the kind of file', () => {
    expect(tempName('m1', 'image/jpeg')).toBe('klin-m1.jpg');
    expect(tempName('m1', 'video/mp4')).toBe('klin-m1.mp4');
    expect(tempName('m1', 'video/quicktime')).toBe('klin-m1.mov');
  });
  it('says what happened, plainly', () => {
    expect(saveText('saved', 'image')).toBe('Saved to your photos.');
    expect(saveText('saved', 'video')).toBe('Saved to your videos.');
    expect(saveText('denied', 'image')).toMatch(/permission/);
    expect(saveText('failed', 'video')).toMatch(/could not be saved/);
  });
});
