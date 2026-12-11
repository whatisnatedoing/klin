import Link from 'next/link';
import { hero } from '@/content/copy';
import { primaryCta, site } from '@/lib/site';
import { WaitlistForm } from './WaitlistForm';
import { HeroScene } from '../HeroScene';
import { SettlingDot } from '../Rise';
import { ArrowDot } from '../ArrowDot';
import { Rings } from '../Rings';

/** Deep Ink with the logo's own cells coming together. The headline, one line, one action. On phones the object comes first. */
export function Hero() {
  const cta = primaryCta();
  return (
    <section aria-labelledby="hero-title" className="ink on-ink">
      <Rings rings={9} step={46} opacity={0.08} className="rings" />
      <div className="wrap grid items-center gap-4 pb-20 pt-2 md:pb-24 lg:grid-cols-12 lg:gap-8 lg:pb-28 lg:pt-10">
        <div className="order-2 lg:order-1 lg:col-span-6">
          <h1 id="hero-title" className="t-display">
            Love, in all the little things
            <span className="sr-only">.</span>
            <SettlingDot />
          </h1>
          <p className="t-lede mt-6 max-w-measure md:mt-8">{hero.support}</p>
          {site.launchState === 'prelaunch' ? (
            <div className="mt-9">
              <WaitlistForm />
            </div>
          ) : (
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href={cta.href} className="btn btn-primary btn-go">{cta.label}<ArrowDot /></Link>
            </div>
          )}
        </div>
        <div className="order-1 lg:order-2 lg:col-span-6"><HeroScene /></div>
      </div>
    </section>
  );
}
