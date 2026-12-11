'use client';

import { useEffect, useRef, useState } from 'react';
import { K_CELLS, K_CHAMFER, K_SIZE } from './brand-cells';

/** A cell of the k as a flat chamfered polygon: the poster, and the whole picture when there is no 3D. */
function polygon(x: number, y: number, w: number, h: number, c: number) {
  return [[x + c, y], [x + w - c, y], [x + w, y + c], [x + w, y + h - c], [x + w - c, y + h], [x + c, y + h], [x, y + h - c], [x, y + c]]
    .map(([px, py]) => `${px},${py}`).join(' ');
}

/**
 * The hero object. The server renders the flat k (so there is always something right on the page, with no JavaScript,
 * no WebGL, reduced motion or data saver on), and a small script upgrades it to the 3D version once the browser is
 * idle. The 3D code (three.js) is a separate chunk that only this component ever requests.
 */
export function HeroScene() {
  const host = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const saver = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
    if (calm || saver) return;

    let handle: { dispose: () => void } | null = null;
    let cancelled = false;
    const start = () => {
      import('./scene3d').then((m) => {
        if (cancelled) return;
        handle = m.mountKScene(el, { onReady: () => setReady(true) });
      }).catch(() => { /* the poster stays */ });
    };
    // Safari has no requestIdleCallback, so fall back to a short timer.
    const idle = 'requestIdleCallback' in window;
    const id = idle ? window.requestIdleCallback(start, { timeout: 1200 }) : window.setTimeout(start, 300);
    return () => {
      cancelled = true;
      if (idle) window.cancelIdleCallback(id); else window.clearTimeout(id);
      handle?.dispose();
    };
  }, []);

  return (
    <div className="hero-scene" data-ready={ready} aria-hidden="true">
      <svg className="hero-poster" viewBox={`-30 -30 ${K_SIZE.width + 60} ${K_SIZE.height + 60}`} focusable="false">
        {K_CELLS.map((c) => (
          <polygon key={`${c.col}-${c.row}`} points={polygon(c.x, c.y, c.w, c.h, K_CHAMFER)} fill={c.group === 0 ? 'var(--rose-fill)' : 'var(--terracotta-fill)'} />
        ))}
      </svg>
      <div ref={host} className="hero-canvas" />
    </div>
  );
}
