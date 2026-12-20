import { describe, expect, it } from 'vitest';
import { ADMIN_ROLES } from '@klin/types';
import { canAccess, canOpenEvidence, canResolveReports, navFor } from './nav';

const keys = (r: Parameters<typeof navFor>[0]) => navFor(r).map((i) => i.key);

describe('navFor', () => {
  it('gives a super_admin every area, in order', () => {
    expect(keys('super_admin')).toEqual(['overview', 'reports', 'users', 'subscriptions', 'waitlist', 'content', 'admins', 'audit']);
  });
  it('moderator: overview and reports only', () => expect(keys('moderator')).toEqual(['overview', 'reports']));
  it('support: reports, users, subscriptions, waitlist', () => expect(keys('support')).toEqual(['overview', 'reports', 'users', 'subscriptions', 'waitlist']));
  it('content_editor: overview and content only', () => expect(keys('content_editor')).toEqual(['overview', 'content']));
  it('finance_readonly: overview and subscriptions only', () => expect(keys('finance_readonly')).toEqual(['overview', 'subscriptions']));
  it('shows nothing to an unknown or missing role', () => {
    expect(navFor(null)).toEqual([]);
    expect(navFor(undefined)).toEqual([]);
    expect(navFor('owner' as never)).toEqual([]);
  });
  it('every role sees Overview, and only a super_admin sees Admins and Audit log', () => {
    for (const r of ADMIN_ROLES) {
      expect(canAccess(r, 'overview')).toBe(true);
      expect(canAccess(r, 'admins')).toBe(r === 'super_admin');
      expect(canAccess(r, 'audit')).toBe(r === 'super_admin');
    }
  });
  it('uses distinct hrefs', () => {
    const hrefs = navFor('super_admin').map((i) => i.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
});

describe('report permissions', () => {
  it('support can read reports but not decide them or open media', () => {
    expect(canAccess('support', 'reports')).toBe(true);
    expect(canResolveReports('support')).toBe(false);
    expect(canOpenEvidence('support')).toBe(false);
  });
  it('moderator and super_admin can', () => {
    for (const r of ['moderator', 'super_admin'] as const) {
      expect(canResolveReports(r)).toBe(true);
      expect(canOpenEvidence(r)).toBe(true);
    }
  });
  it('nobody else can', () => {
    expect(canResolveReports('finance_readonly')).toBe(false);
    expect(canOpenEvidence(null)).toBe(false);
  });
});
