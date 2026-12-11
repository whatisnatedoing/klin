import { describe, expect, it } from 'vitest';
import { fraction, nearLimit, VOICE_MAX_BYTES, VOICE_MAX_MS, voiceClock, voiceLabel, voicePath, voiceProblem, voiceProblemText } from '../features/chat/voice';
import { preview, type Msg } from '../features/chat/list';

describe('voice note limits', () => {
  it('needs a second and at most five minutes', () => {
    expect(voiceProblem(400, 1000)).toBe('too_short');
    expect(voiceProblem(999, 1000)).toBe('too_short');
    expect(voiceProblem(1000, 1000)).toBeNull();
    expect(voiceProblem(VOICE_MAX_MS, 1000)).toBeNull();
    expect(voiceProblem(VOICE_MAX_MS + 400, 1000)).toBeNull();    // recorders round up
    expect(voiceProblem(VOICE_MAX_MS + 600, 1000)).toBe('too_long');
  });
  it('refuses a file over 20 MB, and a length that is not a number', () => {
    expect(voiceProblem(5000, VOICE_MAX_BYTES + 1)).toBe('too_big');
    expect(voiceProblem(5000, VOICE_MAX_BYTES)).toBeNull();
    expect(voiceProblem(5000, null)).toBeNull();
    expect(voiceProblem(NaN, 1000)).toBe('too_short');
  });
  it('says what is wrong in words a person can act on', () => {
    for (const p of ['too_short', 'too_long', 'too_big', 'unreadable', 'mic_denied'] as const) expect(voiceProblemText(p).length).toBeGreaterThan(10);
    expect(voiceProblemText('mic_denied')).toMatch(/settings/);
  });
});

describe('where it is stored', () => {
  it('uses the space, then you, then one file for the message', () => {
    expect(voicePath('rel', 'me', 'msg')).toBe('rel/me/msg.m4a');
  });
});

describe('playback display', () => {
  it('gives progress from 0 to 1 and never beyond', () => {
    expect(fraction(0, 10000)).toBe(0);
    expect(fraction(2500, 10000)).toBe(0.25);
    expect(fraction(12000, 10000)).toBe(1);
    expect(fraction(-5, 10000)).toBe(0);
    expect(fraction(500, 0)).toBe(0);
    expect(fraction(500, null)).toBe(0);
  });
  it('shows the length when stopped and the time left while playing', () => {
    expect(voiceClock(false, 3000, 12000)).toBe('0:12');
    expect(voiceClock(true, 3000, 12000)).toBe('0:09');
    expect(voiceClock(true, 20000, 12000)).toBe('0:00');
    expect(voiceClock(false, 0, null)).toBe('0:00');
  });
  it('warns in the last half minute of a recording', () => {
    expect(nearLimit(269_000)).toBe(false);
    expect(nearLimit(270_000)).toBe(true);
  });
  it('is read out as a voice note with its length', () => {
    expect(voiceLabel('Ada', '18:42', 65000)).toBe('Ada, 18:42: voice note, 1:05');
  });
});

describe('in a reply or quote', () => {
  it('shows as "Voice note"', () => {
    const m = { id: 'x', kind: 'voice', body: null, deleted_at: null } as unknown as Msg;
    expect(preview(m)).toBe('Voice note');
  });
});
