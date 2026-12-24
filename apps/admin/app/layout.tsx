import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';

const dmSans = localFont({
  src: [
    { path: './fonts/dm-sans-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: './fonts/dm-sans-latin-500-normal.woff2', weight: '500', style: 'normal' },
    { path: './fonts/dm-sans-latin-700-normal.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-dm-sans',
  display: 'swap',
});
const outfit = localFont({
  src: [{ path: './fonts/outfit-600.ttf', weight: '600', style: 'normal' }],
  variable: '--font-display',
  display: 'swap',
});

export const metadata: Metadata = {
  title: { default: 'Klin admin', template: '%s · Klin admin' },
  description: 'Internal tools for the Klin team.',
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false, noimageindex: true } },
  referrer: 'no-referrer',
};

export const viewport: Viewport = { themeColor: '#17151C', colorScheme: 'light' };

// Every page reads the session cookie and carries a per-request CSP nonce, so nothing here is prerendered.
export const dynamic = 'force-dynamic';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" data-theme="light" className={`${dmSans.variable} ${outfit.variable}`} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
