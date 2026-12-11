import { describe, expect, it } from 'vitest';
import { darkColors, lightColors } from '../../../packages/config/src/generated/theme';
import { pageOf, toneFor } from '../lib/tone';

describe('tone', () => {
  it('gives each part of the app its colour, by the first part of the route name', () => {
    expect(toneFor('chat')).toBe('rose');
    expect(toneFor('memory/[id]')).toBe('terracotta');
    expect(toneFor('albums/index')).toBe('terracotta');
    expect(toneFor('plan')).toBe('sage');
    expect(toneFor('calendar')).toBe('sage');
    expect(toneFor('home')).toBe('cream');
    expect(toneFor('(onboarding)')).toBe('cream');
    expect(toneFor('diary/index')).toBe('paper');
    expect(toneFor(undefined)).toBe('cream');
  });
  it('colours the page and its hairline in light mode', () => {
    expect(pageOf(lightColors, false, 'cream')).toEqual({ tone: 'cream', color: '#F6EDE7', ring: '#E4D7CE' });
    expect(pageOf(lightColors, false, 'rose').color).toBe(lightColors.roseSubtle);
    expect(pageOf(lightColors, false, 'sage').color).toBe(lightColors.sageSubtle);
    expect(pageOf(lightColors, false, 'terracotta').color).toBe(lightColors.terracottaSubtle);
  });
  it('keeps one border colour in dark mode and uses the dark tints', () => {
    for (const t of ['paper', 'cream', 'rose', 'terracotta', 'sage'] as const) expect(pageOf(darkColors, true, t).ring).toBe(darkColors.borderSubtle);
    expect(pageOf(darkColors, true, 'cream').color).toBe(darkColors.bgCanvas);
    expect(pageOf(darkColors, true, 'rose').color).toBe(darkColors.roseSubtle);
  });
});
