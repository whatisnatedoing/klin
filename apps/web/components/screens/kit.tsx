import type { ReactNode } from 'react';

/**
 * Illustrations of the app. These screens are authored at 390x800 from the real tokens and are NOT screenshots,
 * and the site says so in their alt text. They are tracked in content/screens.manifest.json.
 */

export type PageTone = 'cream' | 'rose' | 'terracotta' | 'sage';
const pageColour: Record<PageTone, string> = { cream: 'var(--bg-canvas)', rose: 'var(--rose-subtle)', terracotta: 'var(--terracotta-subtle)', sage: 'var(--sage-subtle)' };
const pageFill: Record<PageTone, string> = { cream: '#F6EDE7', rose: 'var(--rose-fill)', terracotta: 'var(--terracotta-fill)', sage: 'var(--sage-fill)' };

export function Phone({ children, scale, label, tone = 'cream' }: { children: ReactNode; scale?: number; label: string; tone?: PageTone }) {
  return (
    <div className="phone-scale" style={{ ['--s' as string]: scale }} role="img" aria-label={`${label} screen of the Klin app (illustration)`}>
      <div className="phone" aria-hidden="true">
        <div
          className="relative h-full w-full overflow-hidden text-text-primary"
          style={{ border: '9px solid #17151C', borderRadius: 54, boxShadow: '0 0 0 1px rgba(246,237,231,0.22)', background: pageColour[tone], ['--bg-canvas' as string]: pageColour[tone] }}
        >
          <div className="absolute left-1/2 top-[9px] z-10 h-[26px] w-[92px] -translate-x-1/2 rounded-full bg-[#17151C]" />
          {children}
        </div>
      </div>
    </div>
  );
}

export function StatusBar() {
  return (
    <div className="flex h-[52px] items-end justify-between px-8 pb-1 text-[15px] font-bold">
      <span>9:41</span>
      <span className="flex items-center gap-1.5">
        <svg width="18" height="11" viewBox="0 0 18 11" fill="currentColor"><rect x="0" y="7" width="3" height="4" rx="1" /><rect x="5" y="5" width="3" height="6" rx="1" /><rect x="10" y="2.5" width="3" height="8.5" rx="1" /><rect x="15" y="0" width="3" height="11" rx="1" /></svg>
        <svg width="26" height="12" viewBox="0 0 26 12" fill="none"><rect x="0.5" y="0.5" width="22" height="11" rx="3" stroke="currentColor" opacity=".45" /><rect x="2" y="2" width="17" height="8" rx="2" fill="currentColor" /><rect x="24" y="4" width="2" height="4" rx="1" fill="currentColor" opacity=".45" /></svg>
      </span>
    </div>
  );
}

const icons: Record<string, ReactNode> = {
  Home: <path d="M3.5 11 12 4l8.5 7M5.5 9.5V20h13V9.5M10 20v-5.5h4V20" />,
  Chat: <path d="M4.5 5.5h15V16H10.5l-4.5 3.5V16H4.5z" />,
  Memories: <path d="M4.5 5.5h15v13h-15zM4.5 16l4.5-4.5 3.5 3 2.5-2 5 4.5M15.5 9.5h.01" />,
  Calendar: <path d="M4.5 6.5h15v13h-15zM4.5 10.5h15M8.5 4v4M15.5 4v4" />,
  Profile: <path d="M12 11.5a3.75 3.75 0 1 0 0-7.5 3.75 3.75 0 0 0 0 7.5ZM4.5 20.5c.5-3.6 3.6-5.5 7.5-5.5s7 1.9 7.5 5.5" />,
};

/** The floating pill, as in the app: round buttons, the current one filled. `fade` lets the content dissolve behind it. */
export function TabBar({ active, fade = true, tone = 'cream' }: { active: keyof typeof icons; fade?: boolean; tone?: PageTone }) {
  return (
    <>
      {fade && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[128px]" style={{ background: 'linear-gradient(to top, var(--bg-canvas) 40%, transparent)' }} />}
      <div className="absolute inset-x-4 bottom-5 flex h-[68px] items-center justify-between rounded-full bg-[#1E1B24] px-2 shadow-float">
        {Object.keys(icons).map((k) => (
          <span key={k} className="grid h-[52px] w-[52px] place-items-center rounded-full" style={k === active ? { background: pageFill[tone], color: '#17151C' } : { color: 'rgba(246,237,231,0.72)' }}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="miter" strokeLinecap="square">{icons[k]}</svg>
          </span>
        ))}
      </div>
    </>
  );
}

const avatarTone = {
  rose: 'bg-rose-subtle text-rose-text',
  sage: 'bg-sage-subtle text-sage-text',
  terracotta: 'bg-terracotta-subtle text-terracotta-text',
} as const;

export function Avatar({ initial, tone = 'rose', size = 44, ring = false }: { initial: string; tone?: 'rose' | 'sage' | 'terracotta'; size?: number; ring?: boolean }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold ${avatarTone[tone]} ${ring ? 'ring-2 ring-rose-fill ring-offset-2 ring-offset-bg-canvas' : ''}`}
      style={{ width: size, height: size, fontSize: size * 0.4 }}
    >
      {initial}
    </span>
  );
}

export type Scene = 'sun' | 'hills' | 'window' | 'plate';
export function Photo({ scene = 'sun', tone = 'terracotta', className = '' }: { scene?: Scene; tone?: 'rose' | 'terracotta' | 'sage'; className?: string }) {
  const sub = `var(--${tone}-subtle)`;
  const fill = `var(--${tone}-fill)`;
  const other = tone === 'sage' ? 'var(--rose-subtle)' : 'var(--sage-subtle)';
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" className={`block h-full w-full ${className}`} aria-hidden="true">
      <rect width="100" height="100" fill={sub} />
      {scene === 'sun' && (<><circle cx="66" cy="42" r="15" fill={fill} /><rect y="62" width="100" height="38" fill={other} /></>)}
      {scene === 'hills' && (<><path d="M0 70 Q25 40 50 62 T100 55 V100 H0Z" fill={other} /><path d="M0 82 Q30 60 60 78 T100 72 V100 H0Z" fill={fill} opacity=".7" /></>)}
      {scene === 'window' && (<><rect x="22" y="14" width="56" height="64" fill={other} /><path d="M50 14V78M22 46H78" stroke={sub} strokeWidth="3" /><rect y="80" width="100" height="20" fill={fill} opacity=".6" /></>)}
      {scene === 'plate' && (<><circle cx="50" cy="52" r="30" fill={other} /><circle cx="50" cy="52" r="19" fill={fill} opacity=".75" /></>)}
    </svg>
  );
}

export function Hair() {
  return <div className="rule" />;
}

/** A photo stand-in with the dark fade the app puts under a caption. */
export function PhotoCard({ scene, tone, className = '', children }: { scene?: Scene; tone?: 'rose' | 'terracotta' | 'sage'; className?: string; children: ReactNode }) {
  return (
    <div className={`relative overflow-hidden ${className}`}>
      <div className="absolute inset-0"><Photo scene={scene} tone={tone} /></div>
      <div className="absolute inset-x-0 bottom-0 h-[62%]" style={{ background: 'linear-gradient(to top, rgba(23,21,28,.86) 0%, rgba(23,21,28,.4) 55%, rgba(23,21,28,0) 100%)' }} />
      {children}
    </div>
  );
}

export function PhoneTitle({ children, action }: { children: ReactNode; action?: boolean }) {
  return (
    <div className="flex h-12 items-center justify-between">
      <h3 className="font-serif text-[40px] leading-[44px] tracking-[-0.03em]">{children}</h3>
      {action && <span className="grid h-12 w-12 place-items-center rounded-full bg-[#17151C] text-[#F6EDE7]"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="square"><path d="M12 5v14M5 12h14" /></svg></span>}
    </div>
  );
}
