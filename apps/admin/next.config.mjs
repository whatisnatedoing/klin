import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Same root logic as apps/web: Turbopack must be rooted where node_modules lives (the repo root inside the monorepo).
const appRoot = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(appRoot, '../..');
const root = existsSync(path.join(repoRoot, 'pnpm-workspace.yaml')) ? repoRoot : appRoot;

/** @type {import('next').NextConfig} */
const nextConfig = {
  turbopack: { root },
  reactStrictMode: true,
  poweredByHeader: false,
  // @klin/types ships TypeScript source.
  transpilePackages: ['@klin/types'],
  async headers() {
    // The script and connect rules (nonce per request) are set in proxy.ts. These are the parts that never change.
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), interest-cohort=()' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' },
          { key: 'Cache-Control', value: 'no-store' },
        ],
      },
    ];
  },
};
export default nextConfig;
