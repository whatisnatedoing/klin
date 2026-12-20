import { describe, expect, it } from 'vitest';
import { parseCursor, parseTab, reportsHref } from './query';
import { ageLabel } from './format';

const ID = '3f8c2f1e-9a6b-4c1d-8e55-0a1b2c3d4e5f';

describe('parseTab', () => {
  it('accepts the four statuses', () => {
    for (const s of ['open', 'in_review', 'resolved', 'dismissed']) expect(parseTab(s)).toBe(s);
  });
  it('falls back to open for anything else', () => {
    expect(parseTab(undefined)).toBe('open');
    expect(parseTab('')).toBe('open');
    expect(parseTab('all')).toBe('open');
    expect(parseTab("open' or 1=1")).toBe('open');
  });
  it('takes the first of repeated params', () => expect(parseTab(['resolved', 'open'])).toBe('resolved'));
});

describe('parseCursor', () => {
  it('accepts a uuid', () => expect(parseCursor(ID)).toBe(ID));
  it('drops anything that is not one', () => {
    expect(parseCursor(undefined)).toBeNull();
    expect(parseCursor('12')).toBeNull();
    expect(parseCursor(`${ID}; drop table`)).toBeNull();
    expect(parseCursor([])).toBeNull();
  });
});

describe('reportsHref', () => {
  it('omits defaults', () => expect(reportsHref('open')).toBe('/reports'));
  it('carries the tab and a cursor', () => {
    expect(reportsHref('resolved')).toBe('/reports?status=resolved');
    expect(reportsHref('in_review', ID)).toBe(`/reports?status=in_review&cursor=${ID}`);
  });
  it('ignores a bad cursor', () => expect(reportsHref('open', 'nope')).toBe('/reports'));
});

describe('ageLabel', () => {
  const now = Date.parse('2026-12-20T12:00:00Z');
  it('is short', () => {
    expect(ageLabel('2026-12-20T11:59:30Z', now)).toBe('just now');
    expect(ageLabel('2026-12-20T11:15:00Z', now)).toBe('45 min');
    expect(ageLabel('2026-12-20T07:00:00Z', now)).toBe('5 h');
    expect(ageLabel('2026-12-17T12:00:00Z', now)).toBe('3 d');
    expect(ageLabel('2026-11-01T12:00:00Z', now)).toBe('7 w');
    expect(ageLabel('2026-06-01T12:00:00Z', now)).toBe('6 mo');
  });
  it('is empty for rubbish', () => expect(ageLabel('nope', now)).toBe(''));
});
