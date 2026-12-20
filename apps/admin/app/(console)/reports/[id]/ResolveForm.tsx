'use client';

import { useActionState } from 'react';
import { resolveReport, type ResolveState } from '@/app/actions/reports';

const DONE: Record<NonNullable<ResolveState['done']>, string> = {
  in_review: 'Marked as in review.',
  resolved: 'Report resolved.',
  dismissed: 'Report dismissed.',
};

export function ResolveForm({ reportId, status }: { reportId: string; status: 'open' | 'in_review' }) {
  const [state, action, pending] = useActionState<ResolveState, FormData>(resolveReport, {});
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="reportId" value={reportId} />
      <div>
        <label htmlFor="note" className="label">Note</label>
        <textarea id="note" name="note" maxLength={1000} className="field" aria-describedby="note-hint" placeholder="What you decided and why, in a sentence or two." />
        <p id="note-hint" className="t-caption mt-1">Required to resolve or dismiss. It is kept with the report and in the audit log.</p>
      </div>
      {state.error ? <p role="alert" className="callout callout-error">{state.error}</p> : null}
      {state.done ? <p role="status" className="callout callout-ok">{DONE[state.done]}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button type="submit" name="status" value="resolved" className="btn btn-primary" disabled={pending}>Resolve</button>
        <button type="submit" name="status" value="dismissed" className="btn btn-secondary" disabled={pending}>Dismiss</button>
        {status === 'open' ? <button type="submit" name="status" value="in_review" className="btn btn-secondary" disabled={pending}>Mark in review</button> : null}
      </div>
    </form>
  );
}
