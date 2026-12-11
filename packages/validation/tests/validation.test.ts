import { describe, expect, it } from 'vitest';
import { ageOn, extractInviteCode, formatInviteCode, INVITE_ALPHABET, isAdult, loginSchema, normaliseInviteCode, passwordChecks, registerSchema, resetSchema, toIsoDate, firstName, cleanNickname, avatarPath, NICKNAME_MAX } from '../src/index.ts';

describe('password and email', () => {
  it('accepts a password that meets every rule and refuses each miss with its own message', () => {
    expect(registerSchema.safeParse({ email: 'A@Example.com ', password: 'Tuesday2026x' }).success).toBe(true);
    const msg = (p: string) => registerSchema.safeParse({ email: 'a@b.co', password: p }).error?.issues[0]?.message;
    expect(msg('Short1a')).toMatch(/at least 10/);
    expect(msg('alllowercase12')).toMatch(/capital/);
    expect(msg('ALLUPPERCASE12')).toMatch(/lowercase/);
    expect(msg('NoDigitsHereAtAll')).toMatch(/number/);
    expect(msg('Aa1' + 'x'.repeat(80))).toMatch(/72/);
  });
  it('lowercases and trims the email', () => {
    expect(registerSchema.parse({ email: '  Nate@Example.COM', password: 'Tuesday2026x' }).email).toBe('nate@example.com');
  });
  it('rejects things that are not emails', () => {
    expect(registerSchema.safeParse({ email: 'nate', password: 'Tuesday2026x' }).success).toBe(false);
  });
  it('signing in does not apply the password rules', () => {
    expect(loginSchema.safeParse({ email: 'a@b.co', password: 'old' }).success).toBe(true);
  });
  it('the checklist reports each rule independently', () => {
    expect(passwordChecks('abc').map((c) => c.met)).toEqual([false, true, false, false]);
    expect(passwordChecks('Tuesday2026x').every((c) => c.met)).toBe(true);
  });
  it('a reset needs a six digit code and matching passwords', () => {
    const ok = { code: '123456', password: 'Tuesday2026x', confirm: 'Tuesday2026x' };
    expect(resetSchema.safeParse(ok).success).toBe(true);
    expect(resetSchema.safeParse({ ...ok, code: '12345' }).success).toBe(false);
    expect(resetSchema.safeParse({ ...ok, confirm: 'different' }).error?.issues[0]?.path).toEqual(['confirm']);
  });
});

describe('names and dates', () => {
  it('trims and collapses spaces in a name and bounds its length', () => {
    expect(firstName.parse('  Ada   Lovelace ')).toBe('Ada Lovelace');
    expect(firstName.safeParse('   ').success).toBe(false);
    expect(firstName.safeParse('x'.repeat(51)).success).toBe(false);
  });
  const now = new Date('2026-11-22T12:00:00Z');
  it('only real, past calendar dates become a birthday', () => {
    expect(toIsoDate({ year: 1994, month: 3, day: 10 }, now)).toBe('1994-03-10');
    expect(toIsoDate({ year: 1994, month: 2, day: 31 }, now)).toBeNull();
    expect(toIsoDate({ year: 2000, month: 2, day: 29 }, now)).toBe('2000-02-29');
    expect(toIsoDate({ year: 1900 - 1, month: 1, day: 1 }, now)).toBeNull();
    expect(toIsoDate({ year: 2027, month: 1, day: 1 }, now)).toBeNull();
    expect(toIsoDate({ year: 1994, month: 13, day: 1 }, now)).toBeNull();
    expect(toIsoDate({ year: NaN, month: 1, day: 1 }, now)).toBeNull();
  });
  it('age turns over on the birthday, not before', () => {
    const today = new Date(2026, 10, 22);                 // 22 Nov 2026, local
    expect(ageOn('2008-11-22', today)).toBe(18);
    expect(ageOn('2008-11-23', today)).toBe(17);
    expect(isAdult('2008-11-22', today)).toBe(true);
    expect(isAdult('2008-11-23', today)).toBe(false);
    expect(ageOn('2000-02-29', new Date(2026, 1, 28))).toBe(25);
    expect(ageOn('2000-02-29', new Date(2026, 2, 1))).toBe(26);
  });
});

describe('invitation codes', () => {
  it('the alphabet has 30 symbols and none of the look-alikes', () => {
    expect(INVITE_ALPHABET).toHaveLength(30);
    for (const c of '01ILOU') expect(INVITE_ALPHABET).not.toContain(c);
  });
  it('normalises spacing, dashes and case', () => {
    expect(normaliseInviteCode('k7m2p-9xqta')).toBe('K7M2P9XQTA');
    expect(normaliseInviteCode(' K7M2P 9XQTA ')).toBe('K7M2P9XQTA');
  });
  it('refuses wrong length and look-alike characters', () => {
    expect(normaliseInviteCode('K7M2P9XQT')).toBeNull();
    expect(normaliseInviteCode('K7M2P9XQTAA')).toBeNull();
    expect(normaliseInviteCode('K7M2P9XQT0')).toBeNull();
    expect(normaliseInviteCode('K7M2P9XQTO')).toBeNull();
  });
  it('formats in two groups', () => {
    expect(formatInviteCode('K7M2P9XQTA')).toBe('K7M2P 9XQTA');
    expect(formatInviteCode('k7m2')).toBe('K7M2');
  });
  it('finds the code inside a pasted join link', () => {
    expect(extractInviteCode('Join me on Klin: https://klin.example/join/K7M2P9XQTA')).toBe('K7M2P9XQTA');
    expect(extractInviteCode('K7M2P-9XQTA')).toBe('K7M2P9XQTA');
    expect(extractInviteCode('hello there')).toBeNull();
  });
});

describe('nicknames and photos', () => {
  it('tidies a nickname and treats blank as clearing it', () => {
    expect(cleanNickname('  my   love ')).toEqual({ ok: true, value: 'my love' });
    expect(cleanNickname('   ')).toEqual({ ok: true, value: null });
    expect(cleanNickname('')).toEqual({ ok: true, value: null });
  });
  it('allows exactly the database limit and no more, counting characters not code units', () => {
    expect(cleanNickname('a'.repeat(NICKNAME_MAX)).ok).toBe(true);
    expect(cleanNickname('a'.repeat(NICKNAME_MAX + 1)).ok).toBe(false);
    expect(cleanNickname('💗'.repeat(NICKNAME_MAX)).ok).toBe(true);
  });
  it('keeps a photo inside the person\'s own folder', () => {
    const id = '3f1c2d4e-0000-4000-8000-000000000001';
    expect(avatarPath(id, 'abc123')).toBe(`${id}/abc123.jpg`);
    expect(avatarPath(id, 'abc123').startsWith(`${id}/`)).toBe(true);
  });
});
