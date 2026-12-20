import { describe, expect, it } from 'vitest';
import { checkReason, parseLookup } from './admin-input';

describe('parseLookup', () => {
  it('accepts an exact email, lower-cased and trimmed', () => {
    expect(parseLookup('  Ada@Example.com ')).toEqual({ ok: true, query: 'ada@example.com', kind: 'email' });
  });
  it('accepts an account id', () => {
    const id = '0b1c2d3e-4f50-4a61-8b72-93a4b5c6d7e8';
    expect(parseLookup(id)).toEqual({ ok: true, query: id, kind: 'id' });
  });
  it('refuses partial searches and blanks', () => {
    expect(parseLookup('ada').ok).toBe(false);
    expect(parseLookup('@example.com').ok).toBe(false);
    expect(parseLookup('   ').ok).toBe(false);
  });
});

describe('checkReason', () => {
  it('needs a reason to disable, not to re-enable', () => {
    expect(checkReason('  ', true).ok).toBe(false);
    expect(checkReason('', false)).toEqual({ ok: true, reason: null });
  });
  it('trims a good reason', () => {
    expect(checkReason('  Abuse report 12 ', true)).toEqual({ ok: true, reason: 'Abuse report 12' });
  });
  it('refuses an over-long reason', () => {
    expect(checkReason('x'.repeat(501), true).ok).toBe(false);
  });
});
