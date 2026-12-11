import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme, type TextStyle } from 'react-native';
import { darkColors, floatShadow, glow, lightColors, radius, size, space, type as typeScale, type Colors } from '@klin/config/theme';
import { useThemePreference } from './theme-preference';
import { PageContext } from './tone';

type TypeName = keyof typeof typeScale;
const FAMILY = {
  editorial: { 400: 'Outfit_600SemiBold' },
  ui: { 400: 'DMSans_400Regular', 500: 'DMSans_500Medium', 700: 'DMSans_700Bold' },
} as const;

/** Text style for a named step of the type scale, with the right loaded font file for its weight. */
export function textStyle(name: TypeName): TextStyle {
  const t = typeScale[name];
  const family = t.font === 'editorial' ? FAMILY.editorial[400] : FAMILY.ui[t.weight as 400 | 500 | 700];
  return { fontFamily: family, fontSize: t.size, lineHeight: t.line, letterSpacing: t.tracking };
}

type GlowStops = { base: string; core: string; rose: string; terracotta: string; sage: string };
type Theme = {
  c: Colors; dark: boolean; space: typeof space; radius: typeof radius; size: typeof size;
  /** The stops of the one glow on a screen, for this mode. */
  glow: GlowStops;
  /** Shadow for things that float above content (tab bar, composer). Spread into a style. */
  float: { shadowColor: string; shadowOpacity: number; shadowOffset: { width: number; height: number }; shadowRadius: number; elevation: number };
};
const Ctx = createContext<Theme | null>(null);

function build(dark: boolean): Theme {
  const f = dark ? floatShadow.dark : floatShadow.light;
  return {
    c: dark ? darkColors : lightColors, dark, space, radius, size,
    glow: dark ? glow.dark : glow.light,
    float: { shadowColor: f.color, shadowOpacity: f.opacity, shadowOffset: { width: 0, height: f.offsetY }, shadowRadius: f.radius / 2, elevation: f.elevation },
  };
}
/**
 * The app's light mode is white, with a hairline to hold each surface. The brand cream stays a brand colour
 * (tiles, text on ink), it is just no longer the page. Dark mode and the website are unchanged.
 */
const WHITE_PAGE: Partial<Colors> = {
  bgCanvas: '#FFFFFF', bgRaised: '#FFFFFF', bgElevated: '#FFFFFF', bgSunken: '#F6F2EF',
  borderSubtle: '#E6DED8', actionSecondaryPressed: '#F6F2EF', actionDisabledBg: '#EFE9E5',
};
const LIGHT = { ...build(false), c: { ...lightColors, ...WHITE_PAGE } as Colors };
const DARK = build(true);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const preference = useThemePreference((s) => s.preference);
  const scheme = preference === 'system' ? system : preference;
  const value = useMemo<Theme>(() => (scheme === 'dark' ? DARK : LIGHT), [scheme]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Everything inside is dark whatever the person chose. For the welcome screen, which is always Deep Ink. */
export function ForceDark({ children }: { children: ReactNode }) {
  return <Ctx.Provider value={DARK}>{children}</Ctx.Provider>;
}

export function useTheme(): Theme {
  const t = useContext(Ctx);
  const page = useContext(PageContext);
  const c = t?.c;
  // Inside a page, the canvas and the hairline are that page's colours.
  const themed = useMemo(() => (t && page && c ? { ...t, c: { ...c, bgCanvas: page.color, borderSubtle: page.ring } } : t), [t, page, c]);
  if (!themed) throw new Error('useTheme outside ThemeProvider');
  return themed;
}
