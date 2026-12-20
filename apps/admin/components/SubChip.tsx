import { SUB_STATUS_LABEL } from '@/lib/format';

const TONE: Record<string, { bg: string; fg: string }> = {
  active: { bg: 'var(--sage-subtle)', fg: 'var(--sage-text)' },
  trial: { bg: 'var(--sage-subtle)', fg: 'var(--sage-text)' },
  grace: { bg: 'var(--terracotta-subtle)', fg: 'var(--terracotta-text)' },
  billing_retry: { bg: 'var(--terracotta-subtle)', fg: 'var(--terracotta-text)' },
  cancelled: { bg: 'var(--rose-subtle)', fg: 'var(--rose-text)' },
  expired: { bg: 'var(--bg-sunken)', fg: 'var(--text-secondary)' },
  refunded: { bg: 'var(--bg-sunken)', fg: 'var(--text-secondary)' },
};

export function SubChip({ status }: { status: string }) {
  const t = TONE[status] ?? TONE.expired;
  return <span className="chip" style={{ background: t.bg, color: t.fg }}>{SUB_STATUS_LABEL[status] ?? status}</span>;
}
