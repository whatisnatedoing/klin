import type { Faq } from '@/content/copy';

export function FaqList({ items }: { items: Faq[] }) {
  return (
    <div className="flex flex-col gap-3">
      {items.map((f) => (
        <details key={f.q} className="card group !rounded-[1.75rem] px-6 open:bg-bg-raised">
          <summary className="flex items-center justify-between gap-6 py-5 font-serif text-[1.3125rem] leading-snug">
            <span>{f.q}</span>
            <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-rose-fill text-xl leading-none text-rose-on-fill group-open:hidden">+</span>
            <span aria-hidden="true" className="hidden h-9 w-9 shrink-0 place-items-center rounded-full bg-action-primary-bg text-xl leading-none text-action-primary-text group-open:grid">&minus;</span>
          </summary>
          <p className="max-w-prose pb-6 pr-10 text-text-secondary">{f.a}</p>
        </details>
      ))}
    </div>
  );
}

export function faqJsonLd(items: Faq[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  };
}
