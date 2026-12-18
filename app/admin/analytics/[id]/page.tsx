import Link from 'next/link';
import {notFound, redirect} from 'next/navigation';
import {z} from 'zod';
import {SiteAnalyticsVisit} from '@/components/admin/site-analytics';
import {loadAnalyticsVisit} from '@/src/infrastructure/di/site-analytics';
import {AdminWorkspace} from '@/components/admin/workspace';
import {LinkFeedback} from '@/components/admin/interaction';

export const dynamic = 'force-dynamic';
export default async function AnalyticsVisitPage({params, searchParams}: {
  params: Promise<{id: string}>; searchParams: Promise<{days?: string; section?: string}>;
}) {
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const result = await loadAnalyticsVisit(id.data);
  if (!result.ok && result.error === 'forbidden') redirect('/admin');
  const context = await searchParams;
  const days = context.days === '30' ? 30 : 7;
  const hash = context.section === 'checkout' ? 'checkout-and-payment' : 'recent-visits';
  return <AdminWorkspace active="analytics" title="Visit details" actions={
    <Link href={{pathname:'/admin/analytics', query:{days}, hash}} className="inline-flex min-h-11 items-center gap-2 rounded border border-black/15 px-3 text-sm font-semibold hover:border-ink">Back to report<LinkFeedback/></Link>
  }>
    {!result.ok ? <p role="alert">Analytics is temporarily unavailable.</p> :
      result.value ? <SiteAnalyticsVisit visit={result.value} /> : <p>This visit is no longer available.</p>}
  </AdminWorkspace>;
}
