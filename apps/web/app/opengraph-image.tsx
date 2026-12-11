import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { site } from '@/lib/site';
import { WORDMARK_PATH, WORDMARK_VIEWBOX } from '@/components/brand-paths';

export const alt = 'Klin. Love, in all the little things.';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function Image() {
  const dir = path.join(process.cwd(), 'app/fonts');
  const [head, sans] = await Promise.all([
    readFile(path.join(dir, 'outfit-latin-600-normal.woff')),
    readFile(path.join(dir, 'dm-sans-latin-500-normal.woff')),
  ]);
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', background: 'linear-gradient(135deg, #35242F 0%, #1E1B24 55%, #2A2023 100%)', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '0 96px', position: 'relative' }}>
        <div style={{ position: 'absolute', right: 0, top: 0, width: 360, height: 360, background: '#F4B8C5', opacity: 0.9, clipPath: 'polygon(0 0, 100% 0, 100% 100%, 22% 100%, 0 78%)' }} />
        <div style={{ position: 'absolute', right: 0, bottom: 0, width: 220, height: 220, background: '#E9A77E' }} />
        <svg width="360" height={Math.round(360 * 348 / 952)} viewBox={WORDMARK_VIEWBOX} fill="none">
          <path d={WORDMARK_PATH} fill="#F6EDE7" />
        </svg>
        <div style={{ fontFamily: 'Outfit', fontSize: 76, fontWeight: 600, letterSpacing: -2, lineHeight: 1.02, color: '#F6EDE7', marginTop: 48, maxWidth: 720 }}>{site.tagline}</div>
      </div>
    ),
    { ...size, fonts: [
      { name: 'Outfit', data: head, style: 'normal', weight: 600 },
      { name: 'DM Sans', data: sans, style: 'normal', weight: 500 },
    ] },
  );
}
