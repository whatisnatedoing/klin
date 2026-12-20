import { requireArea } from '@/lib/session';
import type { AreaKey } from '@/lib/nav';
import { Notice, PageHeader } from './PageHeader';

/** A role-guarded stand-in for an area that arrives in the next step. A role that cannot open the area sees the same plain refusal the database would give. */
export async function Placeholder({ area, title, lede }: { area: AreaKey; title: string; lede: string }) {
  const { allowed } = await requireArea(area);
  if (!allowed) return <Forbidden />;
  return (
    <>
      <PageHeader title={title} lede={lede} />
      <Notice title="This page arrives in the next step.">The access rules are already in place; the screen itself is still to come.</Notice>
    </>
  );
}

export function Forbidden() {
  return (
    <>
      <PageHeader title="Not for your role" />
      <Notice title="You don't have access to this area.">Ask a super admin if you think you should.</Notice>
    </>
  );
}
