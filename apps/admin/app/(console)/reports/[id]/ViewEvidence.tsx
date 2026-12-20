'use client';

import { useState } from 'react';

type Shown = { url: string; kind: 'image' | 'video' };

/** Asks the server for a link that works for 60 seconds. The server decides which file: this sends only the report id and a position. */
export function ViewEvidence({ reportId, index, kind }: { reportId: string; index: number; kind: 'image' | 'video' }) {
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<Shown | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function open() {
    setBusy(true); setError(null);
    try {
      const res = await fetch('/api/evidence', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ reportId, index }), cache: 'no-store', credentials: 'same-origin',
      });
      const body = (await res.json().catch(() => ({}))) as { url?: string; kind?: 'image' | 'video'; error?: string };
      if (!res.ok || !body.url) {
        setError(res.status === 403 ? 'Your role does not allow opening this.' : res.status === 401 ? 'You are signed out. Sign in again.' : res.status === 404 ? 'That file could not be found.' : 'The file could not be opened. Try again.');
      } else {
        setShown({ url: body.url, kind: body.kind ?? kind });
      }
    } catch {
      setError('The file could not be opened. Try again.');
    } finally { setBusy(false); }
  }

  return (
    <div className="space-y-3">
      {!shown ? (
        <button type="button" onClick={open} disabled={busy} className="btn btn-secondary btn-sm">
          {busy ? 'Opening…' : `View ${kind === 'video' ? 'video' : 'image'}`}
        </button>
      ) : (
        <div className="space-y-2">
          {shown.kind === 'video'
            ? <video src={shown.url} controls playsInline preload="metadata" className="max-h-[28rem] w-full rounded-lg bg-[#17151C]" />
            // eslint-disable-next-line @next/next/no-img-element
            : <img src={shown.url} alt="Evidence the reporter attached" referrerPolicy="no-referrer" className="max-h-[28rem] w-auto max-w-full rounded-lg" />}
          <p className="t-caption">This link stopped working after a minute. Opening it was recorded in the audit log.</p>
        </div>
      )}
      {error ? <p role="alert" className="callout callout-error">{error}</p> : null}
    </div>
  );
}
