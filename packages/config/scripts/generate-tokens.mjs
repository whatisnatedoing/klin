// Generates every platform's design tokens from src/tokens.json (the single source of truth).
//   node packages/config/scripts/generate-tokens.mjs           write files
//   node packages/config/scripts/generate-tokens.mjs --check   fail if generated files are stale (CI)
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const tokens = JSON.parse(readFileSync(join(root, 'src/tokens.json'), 'utf8'));
const outDir = join(root, 'src/generated');
const check = process.argv.includes('--check');

const kebab = (s) => s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();

// Flatten one colour mode into { 'bg-canvas': '#...', 'rose-fill': '#...', ... }
function flatten(mode) {
  const c = tokens.color[mode];
  const out = {};
  for (const [k, v] of Object.entries(c.bg)) out[`bg-${kebab(k)}`] = v;
  if (!out['bg-elevated']) out['bg-elevated'] = out['bg-raised']; // light mode: sheets use raised + shadow
  for (const [k, v] of Object.entries(c.text)) out[`text-${kebab(k)}`] = v;
  for (const [k, v] of Object.entries(c.border)) out[`border-${kebab(k)}`] = v;
  for (const [name, a] of Object.entries(c.accent)) for (const [k, v] of Object.entries(a)) out[`${name}-${kebab(k)}`] = v;
  for (const [name, a] of Object.entries(c.action)) for (const [k, v] of Object.entries(a)) out[`action-${name}-${kebab(k)}`] = v;
  for (const [name, a] of Object.entries(c.status)) for (const [k, v] of Object.entries(a)) out[`status-${name}-${kebab(k)}`] = v;
  return out;
}
const light = flatten('light');
const dark = flatten('dark');
// Non-colour values that change with the mode: the float shadow and the glow stops.
const modeExtras = (mode) => ({
  'shadow-float': tokens.elevation.float[mode],
  ...Object.fromEntries(Object.entries(tokens.glow[mode]).map(([k, v]) => [`glow-${k}`, v])),
});

const banner = (cmt) => `${cmt} GENERATED FILE. Do not edit. Source: packages/config/src/tokens.json. Run: node packages/config/scripts/generate-tokens.mjs\n`;

// ---------- CSS variables ----------
const vars = (map, indent = '  ') => Object.entries(map).map(([k, v]) => `${indent}--${k}: ${v};`).join('\n');
const staticVars = [
  ...Object.entries(tokens.space).map(([k, v]) => `  --space-${k}: ${v}px;`),
  ...Object.entries(tokens.radius).map(([k, v]) => `  --radius-${k}: ${v}px;`),
  `  --font-ui: "${tokens.font.ui}", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;`,
  `  --font-editorial: "${tokens.font.editorial}", Georgia, "Times New Roman", serif;`,
  `  --shadow-sheet: ${tokens.elevation.sheet};`,
  `  --motion-instant: ${tokens.motion.duration.instant}ms;`,
  `  --motion-quick: ${tokens.motion.duration.quick}ms;`,
  `  --motion-base: ${tokens.motion.duration.base}ms;`,
  `  --motion-slow: ${tokens.motion.duration.slow}ms;`,
  `  --ease-standard: cubic-bezier(${tokens.motion.easing.standard.join(',')});`,
  `  --ease-decelerate: cubic-bezier(${tokens.motion.easing.decelerate.join(',')});`,
  `  --ease-accelerate: cubic-bezier(${tokens.motion.easing.accelerate.join(',')});`,
].join('\n');
const css = `${banner('/*')}*/
:root {
${vars(light)}
${vars(modeExtras('light'))}
${staticVars}
  color-scheme: light;
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
${vars(dark, '    ')}
${vars(modeExtras('dark'), '    ')}
    color-scheme: dark;
  }
}
:root[data-theme="dark"] {
${vars(dark)}
${vars(modeExtras('dark'))}
  color-scheme: dark;
}
@media (prefers-reduced-motion: reduce) {
  :root {
    --motion-quick: 0ms;
    --motion-base: 0ms;
    --motion-slow: 0ms;
  }
}
`;

// ---------- Tailwind preset (v3) ----------
const colorKeys = Object.keys(light);
const twColors = {};
for (const k of colorKeys) twColors[k] = `var(--${k})`;
const twPreset = `${banner('//')}// Colours resolve to CSS variables, so light/dark theming needs no dark: variants.
/** @type {import('tailwindcss').Config} */
module.exports = {
  theme: {
    colors: { transparent: 'transparent', current: 'currentColor', ...${JSON.stringify(twColors, null, 2).replace(/\n/g, '\n    ')} },
    fontFamily: {
      sans: ['var(--font-ui)'],
      serif: ['var(--font-editorial)'],
    },
    // Spacing: Tailwind's default scale is already a 4px grid, so it is kept as is. Token spacing is exposed as CSS variables (--space-*).
    borderRadius: { none: '0', sm: 'var(--radius-sm)', md: 'var(--radius-md)', lg: 'var(--radius-lg)', xl: 'var(--radius-xl)', card: 'var(--radius-card)', tile: 'var(--radius-tile)', hero: 'var(--radius-hero)', full: '9999px' },
    screens: ${JSON.stringify(Object.fromEntries(Object.entries(tokens.breakpoints).map(([k, v]) => [k, `${v}px`])))},
    extend: {
      boxShadow: { sheet: 'var(--shadow-sheet)', float: 'var(--shadow-float)' },
      transitionDuration: { quick: 'var(--motion-quick)', base: 'var(--motion-base)', slow: 'var(--motion-slow)' },
      transitionTimingFunction: { standard: 'var(--ease-standard)', decelerate: 'var(--ease-decelerate)', accelerate: 'var(--ease-accelerate)' },
    },
  },
};
`;

// ---------- React Native / TypeScript theme ----------
const nest = (map) => {
  const o = {};
  for (const [k, v] of Object.entries(map)) {
    const parts = k.split('-'); let cur = o;
    parts.forEach((p, i) => { const key = p.replace(/-(\w)/g, (_, c) => c.toUpperCase()); if (i === parts.length - 1) cur[key] = v; else cur = cur[key] ??= {}; });
  }
  return o;
};
const camel = (s) => s.replace(/-(\w)/g, (_, c) => c.toUpperCase());
const flatCamel = (map) => Object.fromEntries(Object.entries(map).map(([k, v]) => [camel(k), v]));
const ts = `${banner('//')}
export const lightColors = ${JSON.stringify(flatCamel(light), null, 2)} as const;

export const darkColors = ${JSON.stringify(flatCamel(dark), null, 2)} as const;

export type ColorToken = keyof typeof lightColors;
export type Colors = { readonly [K in ColorToken]: string };

export const brand = ${JSON.stringify(tokens.brand, null, 2)} as const;

export const fonts = {
  ui: '${tokens.font.ui}',
  editorial: '${tokens.font.editorial}',
  weights: ${JSON.stringify(tokens.font.weights)},
} as const;

export const type = ${JSON.stringify(tokens.type, null, 2)} as const;
export const space = ${JSON.stringify(tokens.space)} as const;
export const radius = ${JSON.stringify(tokens.radius)} as const;
export const size = ${JSON.stringify(tokens.size)} as const;
export const motion = ${JSON.stringify({ duration: tokens.motion.duration, easing: tokens.motion.easing })} as const;
export const glow = ${JSON.stringify(tokens.glow)} as const;
export const floatShadow = ${JSON.stringify({ light: { color: '#17151C', opacity: 0.1, offsetY: 12, radius: 32, elevation: 8 }, dark: { color: '#000000', opacity: 0.35, offsetY: 12, radius: 32, elevation: 8 } })} as const;

export const theme = { light: lightColors, dark: darkColors, brand, fonts, type, space, radius, size, motion, glow, floatShadow } as const;
export type Theme = typeof theme;
`;

const files = {
  'tokens.css': css,
  'tailwind-preset.cjs': twPreset,
  'theme.ts': ts,
};

// The website is deployed on its own as well as from this monorepo (apps/web can be a standalone repository), so it
// keeps its own copy of the two files it needs instead of reaching into packages/config at build time.
const webDir = join(root, '../../apps/web/styles');
const targets = [
  { dir: outDir, label: 'src/generated', names: Object.keys(files) },
  { dir: webDir, label: '../../apps/web/styles', names: ['tokens.css', 'tailwind-preset.cjs'] },
  { dir: join(root, '../../apps/admin/styles'), label: '../../apps/admin/styles', names: ['tokens.css', 'tailwind-preset.cjs'] },
];

let stale = 0;
for (const { dir, label, names } of targets) {
  if (!check && !existsSync(dir)) mkdirSync(dir, { recursive: true });
  for (const name of names) {
    const content = files[name];
    const p = join(dir, name);
    if (check) {
      const current = existsSync(p) ? readFileSync(p, 'utf8') : '';
      if (current !== content) { console.error(`STALE ${label}/${name}`); stale++; }
    } else { writeFileSync(p, content); console.log('wrote', `${label}/${name}`); }
  }
}
if (check) { console.log(stale ? `${stale} generated file(s) out of date` : 'Generated tokens up to date'); process.exit(stale ? 1 : 0); }
