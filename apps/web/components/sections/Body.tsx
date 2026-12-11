import Link from 'next/link';
import { sections as c } from '@/content/copy';
import { CalendarScreen, ChatScreen, MemoriesScreen } from '../screens/screens';
import { Tour, type TourStep } from './Tour';
import { Rings } from '../Rings';

/* The tour: chat, memories, calendar. One sticky phone, three short steps. */
export function ProductTour() {
  const steps: TourStep[] = [
    { id: 'chat', tone: 'rose', screen: <ChatScreen />, text: (<><h2 className="t-title1">{c.chat.title}</h2><p className="t-lede mt-6 max-w-prose">{c.chat.body}</p></>) },
    { id: 'memories', tone: 'terracotta', screen: <MemoriesScreen />, text: (<><h2 className="t-title1">{c.memories.title}</h2><p className="t-lede mt-6 max-w-prose">{c.memories.body}</p></>) },
    { id: 'calendar', tone: 'sage', screen: <CalendarScreen />, text: (<><h2 className="t-title1">{c.calendar.title}</h2><p className="t-lede mt-6 max-w-prose">{c.calendar.body}</p></>) },
  ];
  return <Tour steps={steps} />;
}

/* A handful of the things inside, as colour blocks. Every line is the same sentence the Features page uses. */
export function Bento() {
  const cells = [
    { k: 'Daily question', v: 'Answer on your own, then see each other’s answers together.', tone: 'rose', cls: 'col-span-2 row-span-2 min-h-[22rem]', big: true },
    { k: 'Love letters', v: 'Write now, schedule for later, or surprise them. Drafts and an archive included.', tone: 'ink', cls: 'col-span-2 min-h-[13rem]' },
    { k: 'Calls', v: 'Voice and video calls between the two of you, with a call history.', tone: 'terracotta', cls: 'col-span-1 min-h-[13rem]' },
    { k: 'Long-distance mode', v: 'Two clocks, shared countdowns and ideas for dates apart.', tone: 'sage', cls: 'col-span-1 min-h-[13rem]' },
    { k: 'Little appreciations', v: 'Send a quick thank-you without opening the whole conversation.', tone: 'paper', cls: 'col-span-2 md:col-span-4 min-h-[9rem]' },
  ] as const;
  return (
    <section aria-labelledby="bento-title" className="wrap mt-16 md:mt-24">
      <h2 id="bento-title" className="t-title1 max-w-[18ch]">All the little things, in one place.</h2>
      <div className="mt-10 grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
        {cells.map((c, i) => (
          <Link key={c.k} href="/features" className={`surface cell-link relative flex flex-col justify-between p-5 no-underline md:p-7 ${c.cls} ${c.tone === 'paper' ? 'card !rounded-hero' : `cut-corner block-${c.tone}`}`} style={{ ['--cut' as string]: i > 0 ? '34px' : '48px', ...(c.tone === 'paper' ? {} : { borderRadius: 'var(--radius-hero)', borderTopRightRadius: 0 }) }}>
            {'big' in c && c.big ? <Rings rings={5} step={36} opacity={0.14} /> : c.tone !== 'paper' ? <Rings rings={3} step={20} opacity={0.12} /> : null}
            <div className="relative">
              <h3 className={`font-serif leading-[1.05] ${'big' in c && c.big ? 'text-[2.5rem] md:text-[3.25rem]' : 'text-[1.5rem] md:text-[1.875rem]'}`}>{c.k}</h3>
              <p className={`mt-3 max-w-[34ch] text-[0.9375rem] leading-[1.45] ${c.tone === 'paper' ? 'text-text-secondary' : 'opacity-85'}`}>{c.v}</p>
            </div>
            <span aria-hidden="true" className="go-circle relative mt-6 self-end"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="square"><path d="M7 17 17 7M8 7h9v9" /></svg></span>
          </Link>
        ))}
      </div>
    </section>
  );
}

/* Privacy, said once and plainly: a white block with rose rings. */
export function World() {
  return (
    <section id="little-world" aria-labelledby="world-title" className="wrap mt-16 md:mt-24">
      <div className="surface cut-corner white px-6 py-20 md:px-14 md:py-32" style={{ ['--cut' as string]: '56px' }}>
        <Rings rings={6} step={38} opacity={0.55} className="text-rose-fill" />
        <h2 id="world-title" className="t-statement relative max-w-[18ch]">{c.world.title}</h2>
        <p className="relative mt-8 max-w-measure text-[1.1875rem] opacity-85">{c.world.body[1]}</p>
        <p className="relative mt-8"><Link href="/privacy" className="chip-soft no-underline">How we protect it</Link></p>
      </div>
    </section>
  );
}
