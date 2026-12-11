// A quiet colour for each part of the app. The page takes it, and the surfaces on it keep a hairline that suits it.
import { createContext } from 'react';
import type { Colors } from '@klin/config/theme';

export type Tone = 'paper' | 'cream' | 'rose' | 'terracotta' | 'sage';

/** The first part of a route's name decides its tone. Anything not listed is cream, the brand colour. The diary stays on white paper. */
const BY_ROOT: Record<string, Tone> = {
  diary: 'paper', chat: 'rose', 'chat-search': 'rose', letters: 'rose', mood: 'rose', daily: 'rose', calls: 'rose',
  memories: 'terracotta', memory: 'terracotta', albums: 'terracotta', timeline: 'terracotta', places: 'terracotta', songs: 'terracotta',
  calendar: 'sage', event: 'sage', plan: 'sage', bucket: 'sage', lists: 'sage', ideas: 'sage', milestones: 'sage', anniversary: 'sage',
  recap: 'sage', surprises: 'sage', distance: 'sage', streaks: 'sage',
};

export function toneFor(routeName: string | undefined | null): Tone {
  const root = (routeName ?? '').split('/')[0] ?? '';
  return BY_ROOT[root] ?? 'cream';
}

const BRAND_CREAM = '#F6EDE7';

/** Hairlines for each tint in light mode: the tint, a step darker. In dark mode every surface keeps the one border colour. */
const RING: Record<Tone, string> = { paper: '#E6DED8', cream: '#E4D7CE', rose: '#EDCBD3', terracotta: '#EBCDB9', sage: '#CDD5C6' };

export type Page = { tone: Tone; color: string; ring: string };

export function pageOf(c: Colors, dark: boolean, tone: Tone): Page {
  const color = { paper: c.bgCanvas, cream: dark ? c.bgCanvas : BRAND_CREAM, rose: c.roseSubtle, terracotta: c.terracottaSubtle, sage: c.sageSubtle }[tone];
  return { tone, color, ring: dark ? c.borderSubtle : RING[tone] };
}

/** Set by the page a screen sits on. useTheme reads it so `bgCanvas` and `borderSubtle` are the colours of that page, wherever they are used inside it. */
export const PageContext = createContext<Page | null>(null);
