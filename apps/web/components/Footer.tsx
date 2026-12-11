import Link from 'next/link';
import { Wordmark } from './Logo';
import { Rings } from './Rings';
import { site } from '@/lib/site';

const links = [
  { label: 'About', href: '/about' },
  { label: 'Features', href: '/features' },
  { label: 'Privacy Policy', href: '/privacy' },
  { label: 'Terms of Service', href: '/terms' },
  { label: 'Support', href: '/support' },
];

export function Footer() {
  const social = Object.entries(site.social).filter(([, v]) => v) as [string, string][];
  const label: Record<string, string> = { instagram: 'Instagram', x: 'X', tiktok: 'TikTok' };

  return (
    <footer className="white white-foot relative mt-24 overflow-hidden">
      <Rings rings={8} step={44} opacity={0.5} className="text-rose-fill" />
      <div className="wrap relative grid gap-10 pb-12 pt-16 md:grid-cols-[1fr_auto] md:items-end">
        <div>
          <Wordmark className="h-12 w-auto text-text-primary md:h-14" />
          <p className="mt-5 max-w-measure font-serif text-[1.5rem] leading-tight">{site.tagline}</p>
        </div>
        <nav aria-label="Footer">
          <ul className="flex flex-wrap gap-2 md:max-w-xl md:justify-end">
            {links.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="chip-soft no-underline">
                  {l.label}
                </Link>
              </li>
            ))}
            {social.map(([k, v]) => (
              <li key={k}>
                <a href={v} className="chip-soft no-underline" rel="noopener noreferrer">
                  {label[k]}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="wrap rule relative flex flex-col gap-2 py-6 md:flex-row md:justify-between">
        <p className="t-caption">
          &copy; {new Date().getFullYear()} Klin. All rights reserved.{' '}
          <span className="whitespace-nowrap">
            {site.builder.prefix}{' '}
            <a href={site.builder.url} rel="noopener noreferrer" className="underline">{site.builder.name}</a>
          </span>
        </p>
      </div>
    </footer>
  );
}
