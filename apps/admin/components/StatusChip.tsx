import type { ReportStatus } from '@klin/types';

const STYLE: Record<ReportStatus, { label: string; bg: string; fg: string }> = {
  open: { label: 'Open', bg: 'var(--terracotta-subtle)', fg: 'var(--terracotta-text)' },
  in_review: { label: 'In review', bg: 'var(--rose-subtle)', fg: 'var(--rose-text)' },
  resolved: { label: 'Resolved', bg: 'var(--sage-subtle)', fg: 'var(--sage-text)' },
  dismissed: { label: 'Dismissed', bg: 'var(--bg-sunken)', fg: 'var(--text-secondary)' },
};

export function StatusChip({ status }: { status: ReportStatus }) {
  const s = STYLE[status] ?? STYLE.open;
  return <span className="chip" style={{ background: s.bg, color: s.fg }}>{s.label}</span>;
}
