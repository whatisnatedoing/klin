'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import type { AdminDailyQuestion, AdminDateIdea } from '@klin/types';
import { saveContent, setContentActive, type ActiveState, type SaveState } from '@/app/actions/content';
import {
  DATE_CATEGORIES, DATE_CATEGORY_LABEL, IDEA_DESCRIPTION, IDEA_TITLE, QUESTION_BODY, QUESTION_CATEGORIES, QUESTION_KIND_LABEL, QUESTION_KINDS, TIER_LABEL, TIERS,
} from '@/lib/content';
import { contentHref, type ContentKind } from '@/lib/query';
import { Cell } from '@/components/Cell';
import { Notice } from '@/components/PageHeader';

type Item = AdminDailyQuestion | AdminDateIdea;
type Panel = null | { item: Item | null; key: number };

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function ContentManager({ kind, items, nextCursor, onFirstPage }: { kind: ContentKind; items: Item[]; nextCursor: string | null; onFirstPage: boolean }) {
  const [panel, setPanel] = useState<Panel>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const noun = kind === 'daily_question' ? 'question' : 'date idea';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p aria-live="polite" role="status" className={notice ? 'callout callout-ok' : 'sr-only'}>{notice ?? ''}</p>
        <button type="button" className="btn btn-primary btn-sm ml-auto" onClick={() => { setNotice(null); setPanel({ item: null, key: Date.now() }); }}>Add {noun}</button>
      </div>

      {panel ? (
        <Cell>
          <ContentForm
            key={panel.key}
            kind={kind}
            item={panel.item}
            onCancel={() => setPanel(null)}
            onSaved={(created) => { setPanel(null); setNotice(created ? `Added. It is switched on unless you chose otherwise.` : 'Saved.'); }}
          />
        </Cell>
      ) : null}

      {items.length === 0 ? (
        <Notice title={onFirstPage ? `No ${noun}s yet.` : 'No more.'}>
          {onFirstPage ? 'Add the first one above.' : <Link href={contentHref(kind)} className="underline">Back to the newest</Link>}
        </Notice>
      ) : (
        <>
          <ul className="overflow-hidden rounded-xl border border-border-subtle bg-bg-raised">
            {items.map((it) => (
              <li key={it.id} className="grid gap-x-4 gap-y-2 border-b border-border-subtle px-4 py-3.5 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_auto]">
                <div className="min-w-0">
                  {'body' in it ? (
                    <p className="break-words font-medium">{it.body}</p>
                  ) : (
                    <>
                      <p className="break-words font-medium">{it.title}</p>
                      <p className="mt-0.5 break-words text-sm text-text-secondary">{it.description}</p>
                    </>
                  )}
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-sm text-text-secondary">
                    <span>{'body' in it ? cap(it.category) : DATE_CATEGORY_LABEL[it.category as keyof typeof DATE_CATEGORY_LABEL] ?? it.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{TIER_LABEL[it.tier as keyof typeof TIER_LABEL] ?? it.tier}</span>
                    {'body' in it ? <><span aria-hidden="true">·</span><span>{QUESTION_KIND_LABEL[it.kind as keyof typeof QUESTION_KIND_LABEL] ?? it.kind}</span></> : it.long_distance_friendly ? <><span aria-hidden="true">·</span><span>Long-distance friendly</span></> : null}
                  </p>
                </div>
                <div className="flex items-start gap-2 sm:justify-end">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setNotice(null); setPanel({ item: it, key: Date.now() }); }} aria-label={`Edit: ${'body' in it ? it.body : it.title}`}>Edit</button>
                  <ActiveToggle kind={kind} id={it.id} active={it.active} />
                </div>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-between gap-3">
            {!onFirstPage ? <Link href={contentHref(kind)} className="btn btn-secondary btn-sm">← Newest</Link> : <span />}
            {nextCursor ? <Link href={contentHref(kind, nextCursor)} className="btn btn-secondary btn-sm">Older →</Link> : <span className="t-caption">End of the list</span>}
          </div>
        </>
      )}
    </div>
  );
}

function ActiveToggle({ kind, id, active }: { kind: ContentKind; id: string; active: boolean }) {
  const [state, action, pending] = useActionState<ActiveState, FormData>(setContentActive, {});
  const on = state.active ?? active;
  return (
    <form action={action} className="flex flex-col items-end gap-1">
      <input type="hidden" name="contentKind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="active" value={String(!on)} />
      <button type="submit" className={`btn btn-sm ${on ? 'btn-primary' : 'btn-secondary'}`} disabled={pending} aria-pressed={on} title={on ? 'Switch off' : 'Switch on'}>
        {pending ? 'Saving…' : on ? 'On' : 'Off'}
      </button>
      {state.error ? <span role="alert" className="field-error max-w-[14rem] text-right">{state.error}</span> : null}
    </form>
  );
}

function Counter({ id, value, max }: { id: string; value: string; max: number }) {
  const n = [...value.trim()].length;
  return <span id={id} className={`t-caption ${n > max ? 'font-bold' : ''}`} style={n > max ? { color: 'var(--status-error-text)' } : undefined}>{n} / {max}</span>;
}

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? <p id={id} className="field-error" role="alert">{message}</p> : null;
}

function ContentForm({ kind, item, onCancel, onSaved }: { kind: ContentKind; item: Item | null; onCancel: () => void; onSaved: (created: boolean) => void }) {
  const [state, action, pending] = useActionState<SaveState, FormData>(async (prev, form) => {
    const next = await saveContent(prev, form);
    if (next.saved) onSaved(next.saved.created);
    return next;
  }, {});
  const f = state.fields ?? {};
  const q = item && 'body' in item ? item : null;
  const d = item && 'title' in item ? item : null;
  const [body, setBody] = useState(q?.body ?? '');
  const [title, setTitle] = useState(d?.title ?? '');
  const [desc, setDesc] = useState(d?.description ?? '');
  const editing = item !== null;

  return (
    <form action={action} className="space-y-5" noValidate>
      <h2 className="text-lg">{editing ? 'Edit' : 'Add'} {kind === 'daily_question' ? 'daily question' : 'date idea'}</h2>
      <input type="hidden" name="contentKind" value={kind} />
      <input type="hidden" name="id" value={item?.id ?? ''} />
      {kind === 'daily_question' ? <input type="hidden" name="locale" value={q?.locale ?? 'en'} /> : null}

      {kind === 'daily_question' ? (
        <>
          <div>
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor="body" className="label">Question</label>
              <Counter id="body-count" value={body} max={QUESTION_BODY.max} />
            </div>
            <textarea id="body" name="body" required value={body} onChange={(e) => setBody(e.target.value)} className="field" aria-invalid={f.body ? true : undefined}
              aria-describedby={`body-hint body-count${f.body ? ' body-err' : ''}`} />
            <p id="body-hint" className="t-caption mt-1">{QUESTION_BODY.min} to {QUESTION_BODY.max} characters. Write it so either of them could answer it.</p>
            <FieldError id="body-err" message={f.body} />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Select name="kind" label="Type" defaultValue={q?.kind ?? 'question'} error={f.kind} options={QUESTION_KINDS.map((k) => [k, QUESTION_KIND_LABEL[k]])} />
            <Select name="category" label="Category" defaultValue={q?.category ?? ''} placeholder="Choose…" error={f.category} options={QUESTION_CATEGORIES.map((c) => [c, cap(c)])} />
            <Select name="tier" label="Offered to" defaultValue={q?.tier ?? 'free'} error={f.tier} options={TIERS.map((t) => [t, TIER_LABEL[t]])} />
          </div>
        </>
      ) : (
        <>
          <div>
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor="title" className="label">Title</label>
              <Counter id="title-count" value={title} max={IDEA_TITLE.max} />
            </div>
            <input id="title" name="title" type="text" required value={title} onChange={(e) => setTitle(e.target.value)} className="field" aria-invalid={f.title ? true : undefined}
              aria-describedby={`title-count${f.title ? ' title-err' : ''}`} />
            <FieldError id="title-err" message={f.title} />
          </div>
          <div>
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor="description" className="label">Description</label>
              <Counter id="description-count" value={desc} max={IDEA_DESCRIPTION.max} />
            </div>
            <textarea id="description" name="description" required value={desc} onChange={(e) => setDesc(e.target.value)} className="field" aria-invalid={f.description ? true : undefined}
              aria-describedby={`description-count${f.description ? ' description-err' : ''}`} />
            <FieldError id="description-err" message={f.description} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select name="category" label="Category" defaultValue={d?.category ?? ''} placeholder="Choose…" error={f.category} options={DATE_CATEGORIES.map((c) => [c, DATE_CATEGORY_LABEL[c]])} />
            <Select name="tier" label="Offered to" defaultValue={d?.tier ?? 'free'} error={f.tier} options={TIERS.map((t) => [t, TIER_LABEL[t]])} />
          </div>
          <label className="check"><input type="checkbox" name="long_distance_friendly" defaultChecked={d?.long_distance_friendly ?? false} /><span>Works for couples who live apart</span></label>
        </>
      )}

      <label className="check"><input type="checkbox" name="active" defaultChecked={item?.active ?? true} /><span>Switched on (offered to couples)</span></label>

      {state.error ? <p role="alert" className="callout callout-error">{state.error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn btn-primary" disabled={pending}>{pending ? 'Saving…' : editing ? 'Save changes' : 'Add'}</button>
        <button type="button" className="btn btn-secondary" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

function Select({ name, label, defaultValue, placeholder, error, options }: {
  name: string; label: string; defaultValue: string; placeholder?: string; error?: string; options: (readonly [string, string])[];
}) {
  return (
    <div>
      <label htmlFor={`f-${name}`} className="label">{label}</label>
      <select id={`f-${name}`} name={name} defaultValue={defaultValue} className="field" aria-invalid={error ? true : undefined} aria-describedby={error ? `f-${name}-err` : undefined} required>
        {placeholder ? <option value="" disabled>{placeholder}</option> : null}
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      <FieldError id={`f-${name}-err`} message={error} />
    </div>
  );
}
