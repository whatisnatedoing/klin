// Verifies WCAG 2.x contrast for every text/background and UI-boundary pair in tokens.json.
// Run: node packages/config/scripts/check-contrast.mjs   (exits 1 on failure — wired into CI)
import { readFileSync } from 'node:fs';
const tokens = JSON.parse(readFileSync(new URL('../src/tokens.json', import.meta.url), 'utf8'));

const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = (h) => { const n = h.replace('#', ''); const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16)); return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

let failed = 0;
const check = (label, fg, bg, min) => {
  const r = ratio(fg, bg);
  const ok = r >= min;
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${r.toFixed(2).padStart(5)} (min ${min})  ${label}  ${fg} on ${bg}`);
};

for (const mode of ['light', 'dark']) {
  const c = tokens.color[mode];
  const surfaces = Object.entries(c.bg).filter(([k]) => k !== 'inverse');
  for (const t of ['primary', 'secondary', 'tertiary']) for (const [s, bg] of surfaces) check(`${mode} text.${t} on bg.${s}`, c.text[t], bg, 4.5);
  for (const [name, a] of Object.entries(c.accent)) {
    for (const [s, bg] of surfaces) check(`${mode} accent.${name}.text on bg.${s}`, a.text, bg, 4.5);
    check(`${mode} accent.${name}.text on its subtle`, a.text, a.subtle, 4.5);
    check(`${mode} accent.${name}.onFill on fill`, a.onFill, a.fill, 4.5);
  }
  for (const [name, s] of Object.entries(c.status)) {
    check(`${mode} status.${name} text on its bg`, s.text, s.bg, 4.5);
    check(`${mode} status.${name} text on canvas`, s.text, c.bg.canvas, 4.5);
  }
  check(`${mode} action.primary text on bg`, c.action.primary.text, c.action.primary.bg, 4.5);
  check(`${mode} action.primary.pressed text`, c.action.primary.text, c.action.primary.pressed, 4.5);
  check(`${mode} secondary border (non-text 3:1) on canvas`, c.action.secondary.border, c.bg.canvas, 3);
  check(`${mode} border.strong (non-text 3:1) on canvas`, c.border.strong, c.bg.canvas, 3);
  check(`${mode} focus ring (non-text 3:1) on canvas`, c.border.focus, c.bg.canvas, 3);
  check(`${mode} focus ring (non-text 3:1) on raised`, c.border.focus, c.bg.raised, 3);
  // The glow: every stop the text can sit on.
  const g = tokens.glow[mode];
  for (const stop of mode === 'light' ? ['base', 'core', 'rose', 'terracotta'] : ['base']) {
    check(`${mode} text.primary on glow.${stop}`, c.text.primary, g[stop], 4.5);
    check(`${mode} text.onGlow on glow.${stop}`, c.text.onGlow, g[stop], 4.5);
  }
  check(`${mode} text.primary on rose band`, c.text.primary, c.accent.rose.band, 4.5);
  check(`${mode} rose.text on rose band`, c.accent.rose.text, c.accent.rose.band, 4.5);
}
console.log(failed ? `\n${failed} pair(s) failed` : '\nAll pairs pass');
process.exit(failed ? 1 : 0);
