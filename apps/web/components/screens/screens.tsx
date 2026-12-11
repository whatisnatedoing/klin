import { Avatar, Hair, Phone, PhoneTitle, Photo, PhotoCard, StatusBar, TabBar } from './kit';

type P = { scale?: number };

function Heart({ size = 12 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-7.5-10.4A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.5c0 5.8-7.5 10.4-7.5 10.4z" /></svg>;
}

export function HomeScreen({ scale }: P) {
  return (
    <Phone scale={scale} label="Home">
      <StatusBar />
      <div className="px-5 pt-2">
        <p className="t-caption !text-[13px]">Friday 13 November</p>
        <h3 className="mt-0.5 font-serif text-[34px] leading-[38px] tracking-[-0.3px]">Good evening, Ade</h3>

        <div className="surface cut-corner glow mt-4 p-[22px]" style={{ ['--cut' as string]: '40px', minHeight: 252 }}>
          <div className="flex items-center gap-3">
            <div className="flex"><Avatar initial="A" size={36} /><span className="-ml-2.5"><Avatar initial="S" tone="terracotta" size={36} /></span></div>
            <p className="text-[16px] font-medium">You and Sam</p>
          </div>
          <div className="mt-[52px] flex items-end gap-6">
            {[['1', 'year'], ['2', 'months'], ['9', 'days']].map(([n, l]) => (
              <div key={l}><p className="font-serif text-[72px] leading-[68px] tracking-[-1px]">{n}</p><p className="mt-0.5 text-[14px] text-text-on-glow">{l}</p></div>
            ))}
          </div>
          <p className="mt-4 text-[14px] text-text-on-glow">Together since 4 September 2025</p>
        </div>

        <div className="mt-3 flex gap-3">
          <div className="flex h-[172px] flex-1 flex-col justify-between rounded-tile bg-terracotta-subtle p-[18px]">
            <p className="flex items-center gap-2 text-[13px] font-medium text-terracotta-text"><i className="block h-2 w-2 bg-terracotta-fill" />Tomorrow</p>
            <div><p className="text-[18px] font-bold leading-6">Dinner, just us</p><p className="mt-0.5 text-[14px] leading-5 text-text-secondary">Saturday 14 November, 7:30pm</p></div>
          </div>
          <div className="card flex h-[172px] flex-1 flex-col justify-between !rounded-tile p-[18px]">
            <div className="flex items-center gap-2"><Avatar initial="S" tone="terracotta" size={26} /><span className="text-[14px] font-bold">Sam</span><span className="ml-auto text-[12px] text-text-secondary">6:44pm</span></div>
            <p className="text-[15px] leading-[21px]">Bring the good umbrella, it looks like rain.</p>
          </div>
        </div>
        <PhotoCard scene="sun" tone="terracotta" className="mt-3 h-[132px] rounded-tile">
          <div className="absolute inset-x-[18px] bottom-4 text-[#F6EDE7]">
            <p className="text-[12px]">Latest memory</p>
            <p className="text-[18px] font-bold leading-6">Window seat, 18:12</p>
          </div>
        </PhotoCard>
      </div>
      <TabBar active="Home" />
    </Phone>
  );
}

export function WelcomeScreen({ scale }: P) {
  return (
    <Phone scale={scale} label="Welcome to your space">
      <StatusBar />
      <div className="flex h-[680px] flex-col justify-center gap-8 px-5">
        <div className="surface cut-corner glow flex items-center justify-center gap-0 px-6 py-14" style={{ ['--cut' as string]: '40px' }}>
          <Avatar initial="A" size={84} />
          <span className="-ml-3"><Avatar initial="S" tone="terracotta" size={84} /></span>
        </div>
        <div className="px-2">
          <h3 className="font-serif text-[40px] leading-[43px]">You&rsquo;re both in.</h3>
          <p className="mt-4 text-[18px] leading-[27px] text-text-secondary">Your space is ready. Start with a message, a photo or today&rsquo;s question.</p>
        </div>
        <span className="btn btn-primary btn-go"><span>Go to your space</span><span className="btn-dot"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="square"><path d="M5 12h14M13 6l6 6-6 6" /></svg></span></span>
      </div>
    </Phone>
  );
}

function Bubble({ me, children }: { me?: boolean; children: React.ReactNode }) {
  return (
    <div className={`flex ${me ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[78%] px-4 py-3 text-[16px] leading-[22px] ${me ? 'rounded-[22px] rounded-br-[6px] bg-[#1E1B24] text-[#F6EDE7]' : 'rounded-[22px] rounded-bl-[6px] border border-border-subtle bg-bg-raised'}`}>{children}</div>
    </div>
  );
}

const inkBand = 'linear-gradient(135deg, #35242F 0%, #1E1B24 55%, #2A2023 100%)';

export function ChatScreen({ scale }: P) {
  return (
    <Phone scale={scale} label="Chat" tone="rose">
      <div className="relative overflow-hidden rounded-b-[30px] pb-4 text-[#F6EDE7]" style={{ background: inkBand }}>
        <StatusBar />
        <div className="flex items-center gap-3 px-5 pt-1">
          <Avatar initial="S" tone="terracotta" size={48} />
          <div className="min-w-0 flex-1">
            <p className="font-serif text-[28px] leading-8">Sam</p>
            <p className="text-[13px] leading-4 text-rose-fill">typing…</p>
          </div>
          {['M6 4.5l3 .5 1.5 4-2 1.5a11 11 0 0 0 5 5l1.5-2 4 1.5.5 3a2.5 2.5 0 0 1-2.5 2.5A15 15 0 0 1 3.5 7 2.5 2.5 0 0 1 6 4.5z', 'M11 17.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM16 16l4.5 4.5'].map((d) => (
            <span key={d} className="grid h-11 w-11 place-items-center rounded-full" style={{ background: 'rgba(246,237,231,0.14)' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="square"><path d={d} /></svg>
            </span>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-2 px-5 pt-4">
        <p className="mb-1.5 self-center rounded-xl bg-bg-raised px-3 py-1 text-[12px] font-medium text-text-secondary">Today</p>
        <Bubble>Are you home yet?</Bubble>
        <Bubble me>Ten minutes away. Need anything?</Bubble>
        <div className="relative mb-3 flex justify-start">
          <div className="max-w-[78%] rounded-[22px] rounded-bl-[6px] border border-border-subtle bg-bg-raised px-4 py-3 text-[16px] leading-[22px]">Bring the good umbrella, it looks like rain.</div>
          <span className="absolute -bottom-3.5 left-3 flex h-[26px] items-center gap-1 rounded-full border border-border-subtle bg-bg-raised px-2.5 text-[12px] font-bold shadow-float" style={{ color: 'var(--rose-text)' }}><Heart size={13} />1</span>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="flex max-w-[78%] flex-col gap-2 rounded-[22px] rounded-br-[6px] bg-[#1E1B24] px-4 py-3 text-[16px] leading-[22px] text-[#F6EDE7]">
            <div className="flex gap-2 rounded-lg px-2 py-1.5 text-[13px] leading-[18px]" style={{ background: 'rgba(246,237,231,.14)' }}><span className="w-[3px] rounded-sm bg-rose-fill" /><span><b className="font-bold">Sam</b> Bring the good umbrella…</span></div>
            <span>Already in the bag.</span>
          </div>
          <span className="text-[12px] text-text-secondary">Seen 6:44pm</span>
        </div>
      </div>
      <div className="absolute inset-x-4 bottom-[104px] flex h-14 items-center rounded-full border border-border-subtle bg-bg-raised pl-[22px] pr-1.5 shadow-float">
        <span className="flex-1 text-[16px] text-text-tertiary">Message</span>
        <span className="grid h-11 w-11 place-items-center rounded-full bg-[#17151C] text-[#F6EDE7]"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="square"><path d="M12 19V6M6 11.5l6-6 6 6" /></svg></span>
      </div>
      <TabBar active="Chat" fade={false} tone="rose" />
    </Phone>
  );
}

function Block({ tone, className = '', cut = 30, children }: { tone: 'rose' | 'sage' | 'ink' | 'paper'; className?: string; cut?: number; children: React.ReactNode }) {
  const bg = { rose: 'var(--rose-fill)', sage: 'var(--sage-fill)', ink: '#1E1B24', paper: '#FFFBF8' }[tone];
  const fg = tone === 'ink' ? '#F6EDE7' : '#17151C';
  return (
    <div className="surface cut-corner flex flex-col justify-end p-4" style={{ background: bg, color: fg, ['--cut' as string]: `${cut}px` }}>
      <div className={className}>{children}</div>
    </div>
  );
}

export function MemoriesScreen({ scale }: P) {
  return (
    <Phone scale={scale} label="Memories" tone="terracotta">
      <StatusBar />
      <div className="px-5 pt-2">
        <PhoneTitle action>Memories</PhoneTitle>
        <div className="mt-4 flex h-12 gap-1 rounded-full border border-border-subtle bg-bg-raised p-1 text-[15px] font-medium">
          <span className="grid flex-1 place-items-center rounded-full bg-[#17151C] text-[#F6EDE7]">All</span>
          <span className="grid flex-1 place-items-center">Hearted</span>
        </div>
        <p className="mb-3 mt-5 text-[16px] font-bold">November 2026</p>
        <PhotoCard scene="window" tone="rose" className="surface cut-corner h-[236px]">
          <span className="absolute left-3.5 top-3.5 rounded-full bg-bg-raised px-3 py-1 text-[12px] font-medium">3 photos</span>
          <div className="absolute inset-x-5 bottom-[18px] flex items-end justify-between text-[#F6EDE7]">
            <div><p className="text-[22px] font-bold leading-7">Rain, and nowhere to be</p><p className="text-[14px] leading-5">Friday 6 November</p></div>
            <span className="flex items-center gap-1.5 rounded-full bg-rose-fill px-3 py-1.5 text-[13px] font-bold text-rose-on-fill"><Heart />2</span>
          </div>
        </PhotoCard>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div className="h-[176px]"><Block tone="rose"><p className="text-[19px] font-bold leading-6">Bad sandwich, great day</p><p className="mt-1 text-[13px]">Sunday 18 October</p></Block></div>
          <div className="h-[176px]"><Block tone="ink"><p className="text-[19px] font-bold leading-6">Jos, long weekend</p><p className="mt-1 text-[13px] opacity-75">Saturday 15 August</p></Block></div>
        </div>
      </div>
      <TabBar active="Memories" tone="terracotta" />
    </Phone>
  );
}

export function CalendarScreen({ scale }: P) {
  // November 2026, weeks start on Monday. 13 November 2026 is a Friday.
  const cells = [26, 27, 28, 29, 30, 31, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30];
  const busy = new Set([14, 28]);
  const trip = new Set([20, 21, 22]);
  return (
    <Phone scale={scale} label="Calendar" tone="sage">
      <StatusBar />
      <div className="px-5 pt-2">
        <PhoneTitle action>Calendar</PhoneTitle>
        <div className="surface cut-corner mt-3 p-4 text-[#F6EDE7]" style={{ background: inkBand, ['--cut' as string]: '44px' }}>
          <div className="flex h-10 items-center justify-between"><p className="font-serif text-[26px]">November 2026</p>
            <span className="flex gap-2">{['M15 5l-7 7 7 7', 'M9 5l7 7-7 7'].map((d) => <span key={d} className="grid h-10 w-10 place-items-center rounded-full" style={{ background: 'rgba(246,237,231,.14)' }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="square"><path d={d} /></svg></span>)}</span>
          </div>
          <div className="mt-2 grid grid-cols-7 text-center text-[12px] font-medium" style={{ color: 'rgba(246,237,231,.6)' }}>{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i}>{d}</span>)}</div>
          <div className="grid grid-cols-7">
            {cells.map((n, i) => {
              const out = i < 6;
              const today = !out && n === 13;
              const picked = !out && n === 14;
              const t = !out && trip.has(n);
              const col = i % 7;
              const before = t && col > 0 && trip.has(n - 1);
              const after = t && col < 6 && trip.has(n + 1);
              return (
                <div key={i} className="relative flex h-11 items-center justify-center">
                  {t && <span className="absolute inset-y-[5px]" style={{ background: 'rgba(244,184,197,.24)', left: before ? 0 : 2, right: after ? 0 : 2, borderRadius: `${before ? 0 : 17}px ${after ? 0 : 17}px ${after ? 0 : 17}px ${before ? 0 : 17}px` }} />}
                  <span className="relative grid h-[38px] w-[38px] place-items-center rounded-full text-[15px]" style={picked ? { background: '#F6EDE7', color: '#17151C', fontWeight: 700 } : today ? { border: '1.5px solid var(--rose-fill)', fontWeight: 700 } : out ? { color: 'rgba(246,237,231,.32)' } : undefined}>{n}</span>
                  {!out && busy.has(n) && <i className="absolute bottom-[3px] block h-[5px] w-[5px] bg-terracotta-fill" />}
                </div>
              );
            })}
          </div>
        </div>
        <p className="mb-3 mt-5 font-serif text-[26px]">Saturday 14 November</p>
        <div className="card flex gap-3.5 p-4">
          <div className="w-14"><p className="font-serif text-[28px] leading-[30px]">7:30</p><p className="text-[12px] text-text-secondary">pm</p></div>
          <span className="w-1 rounded-sm bg-terracotta-fill" />
          <div><p className="text-[16px] font-bold">Dinner, just us</p><p className="text-[14px] text-text-secondary">Saturday 14 November, 7:30pm</p></div>
        </div>
      </div>
      <TabBar active="Calendar" tone="sage" />
    </Phone>
  );
}

export function DailyScreen({ scale }: P) {
  return (
    <Phone scale={scale} label="Today's question">
      <StatusBar />
      <div className="px-6 pt-4">
        <p className="t-caption">Today&rsquo;s question</p>
        <h3 className="mt-2 font-serif text-[32px] leading-[37px]">What is something small that made you smile this week?</h3>
        <div className="mt-7 border-l-[3px] border-rose-fill pl-4">
          <p className="t-caption">You</p>
          <p className="mt-1 text-[17px] leading-[25px]">The way you hummed while making coffee. You didn&rsquo;t know you were doing it.</p>
        </div>
        <div className="mt-6 border-l-[3px] border-sage-fill pl-4">
          <p className="t-caption">Sam</p>
          <p className="mt-1 text-[17px] leading-[25px]">That you remembered the name of my dentist&rsquo;s receptionist.</p>
        </div>
        <p className="mt-10 text-[17px] font-medium">That&rsquo;s today&rsquo;s question done.</p>
        <p className="mt-1 text-[15px] text-text-secondary">Tomorrow&rsquo;s arrives in the morning.</p>
      </div>
    </Phone>
  );
}

export function LetterScreen({ scale }: P) {
  return (
    <Phone scale={scale} label="A letter">
      <StatusBar />
      <div className="px-5 pt-2">
        <p className="t-caption">A letter from Sam</p>
        <div className="mt-3 border border-border-subtle bg-bg-raised px-6 py-7">
          <p className="font-serif font-normal text-[22px] leading-[34px]">Ade,</p>
          <p className="mt-3 font-serif font-normal text-[19px] leading-[31px]">Eleven months ago I would not have believed I could be this calm about a Tuesday.</p>
          <p className="mt-3 font-serif font-normal text-[19px] leading-[31px]">Thank you for the quiet, and for the loud parts too. I kept this to read on our day.</p>
          <p className="mt-6 font-serif font-normal text-[19px] leading-[31px]">Yours,<br />S.</p>
        </div>
        <p className="t-caption mt-4">Arrived on your anniversary</p>
      </div>
    </Phone>
  );
}

export const screenComponents = {
  home: HomeScreen,
  welcome: WelcomeScreen,
  chat: ChatScreen,
  memories: MemoriesScreen,
  calendar: CalendarScreen,
  daily: DailyScreen,
  letter: LetterScreen,
} as const;
