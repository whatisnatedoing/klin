// Klin wordmark, rebuilt from the supplied artwork on one grid.
// Units are px of a 1000-ish canvas; origin is the top-left of the k. y grows downward.
export const P = {
  r: 87,      // row height; the k and l are four rows tall
  p: 97,      // column / stem width
  s: 40,      // cell chamfer (45 degrees)
  S: 48,      // stem + foot chamfer on the i and n
  L: 64,      // shoulder chamfer of the n
  bar: 87,    // thickness of the n's arch = one row
  gap: 16,    // gap between the i's dot and stem
  gKL: 72,    // space after the k
  gLI: 34,    // space between the l foot and the i
  gIN: 40,    // space between the i and the n
  foot: 40,   // how far the l's foot overhangs its stem
};

export function build(o = {}) {
  const { r, p, s, S, L, bar, gap, gKL, gLI, gIN, foot } = { ...P, ...o };
  const y = [0, r, 2 * r, 3 * r, 4 * r];          // row lines, y[4] is the baseline
  const x = [0, p, 2 * p, 3 * p];                 // k column lines
  const xh = y[1] + gap;                          // x-height: top of the i stem and the n
  const pt = (a) => a.map(([px, py]) => `${+px.toFixed(2)} ${+py.toFixed(2)}`).join('L');
  const poly = (a) => `M${pt(a)}Z`;

  // k: 3 columns x 4 rows of chamfered cells that touch at the corners
  const k = [
    [x[0] + s, y[0]], [x[0], y[0] + s], [x[0], y[1]], [x[0] + s, y[1]], [x[0], y[1] + s],
    [x[0], y[2]], [x[0] + s, y[2]], [x[0], y[2] + s], [x[0], y[3]], [x[0] + s, y[3]], [x[0], y[3] + s],
    [x[0], y[4]], [x[1] - s, y[4]], [x[1], y[4] - s], [x[1], y[3]],
    [x[2] - s, y[3]], [x[2], y[3] - s], [x[2], y[3]], [x[2] + s, y[3]], [x[2], y[3] + s], [x[2], y[4]],
    [x[3] - s, y[4]], [x[3], y[4] - s], [x[3], y[3]], [x[3] - s, y[3]], [x[3], y[3] - s], [x[3], y[2]],
    [x[2] + s, y[2]], [x[2], y[2] + s], [x[2], y[2]], [x[2] - s, y[2]], [x[2], y[2] - s], [x[2], y[1]],
    [x[3] - s, y[1]], [x[3], y[1] - s], [x[3], y[0]], [x[2] + s, y[0]], [x[2], y[0] + s], [x[2], y[1]],
    [x[1] + s, y[1]], [x[1], y[1] + s], [x[1], y[1]], [x[1] - s, y[1]], [x[1], y[1] - s], [x[1], y[0]],
  ];
  const kw = x[3];

  // l: a stem and a foot that overhangs to the right, joined like the k's cells
  const xl = kw + gKL, lw = p + foot;
  const l = [
    [xl + s, y[0]], [xl + p, y[0]], [xl + p, y[3] - s], [xl + p - s, y[3]], [xl + lw, y[3]],
    [xl + lw, y[4] - s], [xl + lw - s, y[4]], [xl, y[4]], [xl, y[3] + s], [xl + s, y[3]], [xl, y[3]], [xl, y[0] + s],
  ];

  // i: a dot cell (same as the k's) and a stem
  const xi = xl + lw + gLI;
  const iDot = [[xi + s, y[0]], [xi + p, y[0]], [xi + p, y[1] - s], [xi + p - s, y[1]], [xi, y[1]], [xi, y[0] + s]];
  const iStem = [[xi + S, xh], [xi + p, xh], [xi + p, y[4] - S], [xi + p - S, y[4]], [xi, y[4]], [xi, xh + S]];

  // n: arch with chamfered shoulders, one row thick
  const xn = xi + p + gIN, nw = 2 * p + r;
  const n = [
    [xn + L, xh], [xn + nw - L, xh], [xn + nw, xh + L], [xn + nw, y[4] - S], [xn + nw - S, y[4]], [xn + p + r, y[4]],
    [xn + p + r, xh + bar], [xn + p, xh + bar], [xn + p, y[4] - S], [xn + p - S, y[4]], [xn, y[4]], [xn, xh + L],
  ];
  const parts = { k, l, iDot, iStem, n };
  const d = Object.values(parts).map(poly).join('');
  return { parts, d, width: xn + nw, height: y[4], kw, xh, glyphX: { k: 0, l: xl, i: xi, n: xn }, kd: poly(k) };
}
