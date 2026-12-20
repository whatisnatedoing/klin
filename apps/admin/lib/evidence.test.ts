import { describe, expect, it } from 'vitest';
import { confirmedBy, isSafeStoragePath, mediaOf, parseMediaIndex, pickEvidence, textOf } from './evidence';

const evidence = {
  v: 1,
  text: 'the message the reporter chose',
  media: [
    { bucket: 'chat-media', path: 'rel1/u1/a.jpg', kind: 'image' },
    { bucket: 'chat-media', path: 'rel1/u1/b.mp4', kind: 'video' },
  ],
};

describe('pickEvidence', () => {
  it('takes the path from the report, by position', () => {
    expect(pickEvidence(evidence, 0)).toEqual({ bucket: 'chat-media', path: 'rel1/u1/a.jpg', kind: 'image' });
    expect(pickEvidence(evidence, 1)?.path).toBe('rel1/u1/b.mp4');
  });
  it('refuses an index that is not a whole number in range', () => {
    for (const bad of [-1, 2, 0.5, NaN, '0', null, undefined, { path: 'x' }]) expect(pickEvidence(evidence, bad)).toBeNull();
  });
  it('refuses when the report has no media', () => {
    expect(pickEvidence({ v: 1, text: 'hi' }, 0)).toBeNull();
    expect(pickEvidence(null, 0)).toBeNull();
  });
  it('refuses a stored path that tries to leave its folder', () => {
    expect(pickEvidence({ media: [{ bucket: 'b', path: '../secret', kind: 'image' }] }, 0)).toBeNull();
    expect(pickEvidence({ media: [{ bucket: 'b', path: '/abs', kind: 'image' }] }, 0)).toBeNull();
    expect(pickEvidence({ media: [{ bucket: '../b', path: 'x', kind: 'image' }] }, 0)).toBeNull();
  });
  it('skips malformed entries when counting', () => {
    expect(mediaOf({ media: [{ bucket: 1 }, null, { bucket: 'b', path: 'p', kind: 'image' }] })).toHaveLength(1);
  });
});

describe('isSafeStoragePath', () => {
  it('accepts plain relative paths', () => expect(isSafeStoragePath('a/b/c.jpg')).toBe(true));
  it('rejects traversal, absolute, empty segments and schemes', () => {
    for (const p of ['', '/a', 'a//b', 'a/../b', './a', 'a\\b', 'https://evil/x', 'a/b/']) expect(isSafeStoragePath(p)).toBe(false);
  });
});

describe('parseMediaIndex', () => {
  it('bounds to the list', () => {
    expect(parseMediaIndex(0, 1)).toBe(0);
    expect(parseMediaIndex(1, 1)).toBeNull();
  });
});

describe('confirmedBy', () => {
  const ref = { bucket: 'chat-media', path: 'rel1/u1/a.jpg', kind: 'image' as const };
  it('signs only what the audit RPC returned for this report', () => {
    expect(confirmedBy(ref, [ref])).toBe(true);
    expect(confirmedBy(ref, [{ bucket: 'chat-media', path: 'other.jpg', kind: 'image' }])).toBe(false);
    expect(confirmedBy(ref, [])).toBe(false);
    expect(confirmedBy(ref, null)).toBe(false);
  });
});

describe('textOf', () => {
  it('returns the snapshot text or null', () => {
    expect(textOf(evidence)).toBe('the message the reporter chose');
    expect(textOf({ v: 1, text: '   ' })).toBeNull();
    expect(textOf(undefined)).toBeNull();
  });
});
