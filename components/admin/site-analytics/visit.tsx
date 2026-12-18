import Link from 'next/link';
import type {VisitTimeline} from '@/src/domain/site-analytics';
import {activeDuration, analyticsLabel} from '@/src/interface/site-analytics';
import {formatNewZealandDateTime} from '@/src/interface/format';

export function SiteAnalyticsVisit({visit}: {visit: VisitTimeline}) {
  const seconds = visit.path.reduce((sum, page) => sum + page.activeSeconds, 0);
  return <div className="space-y-5">
    <p className="text-sm text-steel">
      <span className="capitalize">{visit.channel} · {visit.device}</span>
      {visit.campaign ? ` · ${visit.campaign}` : ''} · {activeDuration(seconds)} active
    </p>
    <section className="rounded-xl border border-black/10 bg-white p-5">
      <h2 className="text-lg font-bold">Pages in order</h2>
      <ol className="mt-3 divide-y divide-black/10 text-sm">
        {visit.path.map(page => <li key={page.pageId} className="flex flex-wrap justify-between gap-2 py-3">
          <span className="break-all">{page.path}</span>
          <span className="text-steel">{formatNewZealandDateTime(page.viewedAt)} · {activeDuration(page.activeSeconds)}</span>
        </li>)}
      </ol>
    </section>
    <section className="rounded-xl border border-black/10 bg-white p-5">
      <h2 className="text-lg font-bold">Event timeline</h2>
      <ol className="mt-3 divide-y divide-black/10 text-sm">
        {visit.timeline.map((event, index) => <li key={`${event.at}:${index}`} className="flex flex-wrap justify-between gap-2 py-3">
          <div><span className="font-bold">{analyticsLabel(event.name)}</span>
            {event.path && <span className="ml-2 break-all text-steel">{event.path}</span>}
            {event.reason && <span className="ml-2">{analyticsLabel(event.reason)}</span>}
            {event.orderId && <Link className="ml-2 underline" href={`/admin/orders/${event.orderId}`}>View order</Link>}
          </div>
          <time dateTime={event.at} className="text-steel">{formatNewZealandDateTime(event.at)}</time>
        </li>)}
      </ol>
    </section>
  </div>;
}
