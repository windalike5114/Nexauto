import Link from 'next/link';
import {redirect} from 'next/navigation';
import {SiteAnalyticsOverview} from '@/components/admin/site-analytics';
import {loadSiteAnalytics} from '@/src/infrastructure/di/site-analytics';
import {AdminWorkspace} from '@/components/admin/workspace';
import {LinkFeedback} from '@/components/admin/interaction';
import {UnfinishedCheckouts} from '@/components/admin/unfinished-checkouts';
import {loadUnfinishedCheckouts} from '@/src/infrastructure/di/checkout-progress';

export const dynamic = 'force-dynamic';
export default async function AnalyticsPage({searchParams}: {searchParams: Promise<{days?: string}>}) {
  const days = (await searchParams).days === '30' ? 30 : 7;
  const [result, progress] = await Promise.all([loadSiteAnalytics(days),loadUnfinishedCheckouts()]);
  if (!result.ok && result.error === 'forbidden') redirect('/admin');
  return <AdminWorkspace active="analytics" actions={<PeriodLinks days={days} />}>
    {result.ok ? <SiteAnalyticsOverview data={result.value} days={days} /> :
      <p role="alert" className="rounded border border-black/10 bg-white p-5">Analytics is temporarily unavailable.</p>}
    <UnfinishedCheckouts progress={progress.ok ? progress.value : null}/>
  </AdminWorkspace>;
}

function PeriodLinks({days}:{days:7|30}) {
  return <nav aria-label="Reporting period" className="flex flex-wrap gap-2 text-sm">
    {[7, 30].map(period => <Link key={period} href={{pathname:'/admin/analytics', query:{days:period}}}
      aria-current={days === period ? 'page' : undefined}
      className="inline-flex min-h-11 items-center gap-2 rounded border border-black/15 bg-white px-3 font-semibold hover:border-ink focus-visible:outline-2 focus-visible:outline-signal aria-[current=page]:bg-ink aria-[current=page]:text-white">
      Last {period} days<LinkFeedback/>
    </Link>)}
  </nav>;
}
