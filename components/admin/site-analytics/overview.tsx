import Link from 'next/link';
import type {AnalyticsCounts, AnalyticsOverview} from '@/src/domain/site-analytics';
import {activeDuration, analyticsLabel} from '@/src/interface/site-analytics';
import {formatMoney, formatNewZealandDateTime} from '@/src/interface/format';
import {LinkFeedback} from '@/components/admin/interaction';

const stages: {key: keyof AnalyticsCounts; label: string}[] = [
  {key: 'visits', label: 'Visits'}, {key: 'products', label: 'Viewed a product'},
  {key: 'carts', label: 'Added to cart'}, {key: 'checkout', label: 'Opened checkout'},
  {key: 'handedOff', label: 'Payment session created'}, {key: 'paid', label: 'Paid'},
];
const card = 'space-y-4 rounded-xl border border-black/10 bg-white p-5 shadow-sm';
const table = 'w-full min-w-max text-left text-sm [&_th]:px-3 [&_th]:py-2 [&_td]:border-t [&_td]:border-black/10 [&_td]:px-3 [&_td]:py-3';

export function SiteAnalyticsOverview({data, days}: {data: AnalyticsOverview; days: 7 | 30}) {
  return <div className="space-y-6">
    <Funnel counts={data.funnel} />
    <Orders data={data} days={days} />
    <Sources sources={data.sources} />
    <div className="grid gap-6 xl:grid-cols-2"><Pages pages={data.pages} /><Events events={data.events} /></div>
    <Visits visits={data.visits} days={days} />
  </div>;
}

function Funnel({counts}: {counts: AnalyticsCounts}) {
  return <section className={card}>
    <h2 className="text-lg font-bold">Shopping funnel</h2>
    <p className="text-sm text-steel">Each stage counts a recorded visit once.</p>
    <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {stages.map(stage => <li className="border-l-2 border-signal pl-3" key={stage.key}>
        <span className="block text-sm text-steel">{stage.label}</span>
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-black tabular-nums">{counts[stage.key]}</span>
          {stage.key !== 'visits' && counts.visits > 0 && (
            <span className="text-sm text-steel">{(100 * counts[stage.key] / counts.visits).toFixed(1)}%</span>
          )}
        </div>
      </li>)}
    </ol>
  </section>;
}

function Orders({data, days}: {data: AnalyticsOverview; days: 7 | 30}) {
  const summary = data.checkouts;
  return <section id="checkout-and-payment" className={card}>
    <h2 className="text-lg font-bold">Checkout and payment</h2>
    <p className="text-sm text-steel">
      {summary.orders} orders · {summary.paid} paid · {summary.open} awaiting payment · {summary.expired} expired · {summary.errors} checkout errors · {summary.failures} failed payment attempts
    </p>
    {!data.recent.length ? <p className="text-sm text-steel">No checkout records in this period.</p> :
      <div className="overflow-x-auto"><table className={table}>
        <thead><tr><th scope="col">NZ time</th><th scope="col">Order</th><th scope="col">Total</th><th scope="col">Status</th><th scope="col">Reason</th><th scope="col">Visit</th></tr></thead>
        <tbody>{data.recent.map((row, index) => <tr key={`${row.createdAt}:${index}`}>
          <td>{formatNewZealandDateTime(row.createdAt)}</td>
          <td>{row.orderId ? <Link href={`/admin/orders/${row.orderId}`} className="underline">{row.orderNumber ?? row.orderId.slice(0,8)}</Link> : '—'}</td>
          <td>{row.total === null ? '—' : formatMoney(row.total)}</td>
          <td>{analyticsLabel(row.status)}</td>
          <td>{row.reason ? analyticsLabel(row.reason) : ['open','expired','session_missing','failed'].includes(row.status) ? 'Unknown' : '—'}</td>
          <td>{row.visitId ? <VisitLink id={row.visitId} days={days} section="checkout">View visit</VisitLink> : '—'}</td>
        </tr>)}</tbody>
      </table></div>}
  </section>;
}

function Sources({sources}: {sources: AnalyticsOverview['sources']}) {
  return <section className={card}>
    <h2 className="text-lg font-bold">Traffic sources</h2>
    {sources.length ? <div className="overflow-x-auto"><table className={table}>
      <thead><tr><th scope="col">Source</th><th scope="col">Device</th><th scope="col">Campaign</th>
        {stages.map(stage => <th scope="col" key={stage.key}>{stage.label}</th>)}</tr></thead>
      <tbody>{sources.map(row => <tr key={`${row.channel}:${row.device}:${row.campaign}`}>
        <td className="capitalize">{row.channel}</td><td className="capitalize">{row.device}</td><td>{row.campaign ?? '—'}</td>
        {stages.map(stage => <td className="tabular-nums" key={stage.key}>{row[stage.key]}</td>)}
      </tr>)}</tbody>
    </table></div> : <p className="text-sm text-steel">No consented visits in this period.</p>}
  </section>;
}

function Pages({pages}: {pages: AnalyticsOverview['pages']}) {
  return <section className={card}><h2 className="text-lg font-bold">Most viewed pages</h2>
    {pages.length ? <div className="overflow-x-auto"><table className={table}>
      <thead><tr><th scope="col">Page</th><th scope="col">Views</th><th scope="col">Average active time</th></tr></thead>
      <tbody>{pages.map(row => <tr key={row.path}><td>{row.path}</td><td>{row.views}</td>
        <td>{activeDuration(row.activeSeconds / row.views)}</td></tr>)}</tbody>
    </table></div> : <p className="text-sm text-steel">No page views recorded.</p>}
  </section>;
}

function Events({events}: {events: AnalyticsOverview['events']}) {
  return <section className={card}><h2 className="text-lg font-bold">Events</h2>
    {events.length ? <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm">
      {events.map(row => <div className="contents" key={row.name}><dt>{analyticsLabel(row.name)}</dt><dd className="tabular-nums">{row.count}</dd></div>)}
    </dl> : <p className="text-sm text-steel">No events recorded.</p>}
  </section>;
}

function Visits({visits, days}: {visits: AnalyticsOverview['visits']; days: 7 | 30}) {
  return <section id="recent-visits" className={card}><h2 className="text-lg font-bold">Recent visits</h2>
    {visits.length ? <div className="overflow-x-auto"><table className={table}>
      <thead><tr><th scope="col">NZ time</th><th scope="col">Landing page</th><th scope="col">Source</th><th scope="col">Device</th></tr></thead>
      <tbody>{visits.map(row => <tr key={row.visitId}>
        <td><VisitLink id={row.visitId} days={days} section="visits">{formatNewZealandDateTime(row.startedAt)}</VisitLink></td>
        <td>{row.path}</td><td className="capitalize">{row.channel}</td><td className="capitalize">{row.device}</td>
      </tr>)}</tbody>
    </table></div> : <p className="text-sm text-steel">No consented visits in this period.</p>}
  </section>;
}

function VisitLink({id, days, section, children}: {
  id: string; days: 7 | 30; section: 'checkout' | 'visits'; children: string;
}) {
  return <Link href={{pathname:`/admin/analytics/${id}`, query:{days, section}}}
    className="inline-flex min-h-11 items-center gap-2 underline underline-offset-4 hover:text-signal focus-visible:outline-2 focus-visible:outline-signal">
    {children}<LinkFeedback/>
  </Link>;
}
