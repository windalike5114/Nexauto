import Link from 'next/link';
import {formatMoney,formatNewZealandDateTime} from '@/src/interface/format';
import {buildOrderDetailHref, buildPageHref, type AdminOrderListResult, type AdminOrderListItem} from '@/src/interface/admin';
import type {AdminOrderListQuery} from '@/lib/domain/admin';
import {appRoute} from '@/src/interface/navigation';
import {LinkFeedback} from '@/components/admin/interaction';
import {AdminAttentionBadge} from './admin-attention-badge';
import {AdminOrderEmpty} from './admin-order-empty';
import {AdminOrderFilters} from './admin-order-filters';
import {AdminOrderPagination} from './admin-order-pagination';
import {AdminOrderStatusBadge} from './admin-order-status-badge';

const columns='xl:grid-cols-[150px_110px_minmax(0,1.2fr)_90px_100px_110px_minmax(0,1fr)_88px]';

export function AdminOrderList({result}:{result:AdminOrderListResult}){
  return <section aria-label="Order results" className="grid gap-4">
    <AdminOrderFilters key={buildPageHref(result.activeFilters, 1)} query={result.activeFilters}/>
    <div id="order-results" tabIndex={-1} className="scroll-mt-4">
      {result.orders.length?<OrderTable orders={result.orders} query={result.activeFilters}/>:<AdminOrderEmpty/>}
    </div>
    <AdminOrderPagination pagination={result.pagination} query={result.activeFilters}/>
  </section>;
}

function OrderTable({orders, query}:{orders:AdminOrderListItem[]; query:AdminOrderListQuery}){
  return <div role="table" aria-label="Orders" className="overflow-hidden rounded-xl border border-black/10 bg-white">
    <div role="rowgroup" className="sr-only xl:not-sr-only">
      <div role="row" className={`grid gap-2 border-b border-black/10 bg-zinc-50 px-4 py-3 text-xs font-bold text-steel ${columns}`}>
        {['Order','Date','Customer','Total','Payment','Fulfilment','Vehicle / Attention','Actions'].map(label=>
          <span key={label} role="columnheader" className={label==='Actions'?'sr-only':''}>{label}</span>)}
      </div>
    </div>
    <div role="rowgroup" className="divide-y divide-black/10">{orders.map(order=><AdminOrderRow key={order.id} order={order} href={buildOrderDetailHref(order.detailUrl, query)}/>)}</div>
  </div>;
}

function AdminOrderRow({order, href}:{order:AdminOrderListItem; href:string}){
  return <article role="row" className={`grid grid-cols-2 gap-3 px-4 py-4 text-sm hover:bg-zinc-50 focus-within:bg-zinc-50 xl:items-start xl:gap-2 ${columns}`}>
    <OrderCell heading="Order"><OrderLink href={href} className="break-words font-mono text-base font-bold underline decoration-black/25 underline-offset-4 hover:text-signal">{order.orderNumber}</OrderLink></OrderCell>
    <OrderCell heading="Date"><time dateTime={order.createdAt} className="text-steel">{formatNewZealandDateTime(order.createdAt)}</time></OrderCell>
    <OrderCell heading="Customer"><p className="font-semibold">{order.customerName??'Guest customer'}</p>
      <p className="mt-1 break-all text-xs text-steel">{order.customerEmail??'No email'}</p><p className="mt-1 text-xs capitalize text-steel">{order.accountType}</p>
    </OrderCell>
    <OrderCell heading="Total"><p className="font-bold">{formatMoney(order.totalMinor/100)}</p></OrderCell>
    <OrderCell heading="Payment"><AdminOrderStatusBadge label={order.paymentStatusLabel} tone={order.orderStatus==='paid'?'good':order.orderStatus==='failed'?'danger':'neutral'}/></OrderCell>
    <OrderCell heading="Fulfilment"><AdminOrderStatusBadge label={order.fulfilmentStatusLabel} tone={order.fulfilmentStatus==='issue'?'danger':order.fulfilmentStatus==='fulfilled'?'good':'warning'}/></OrderCell>
    <OrderCell heading="Vehicle / Attention"><p className="font-semibold">{order.vehicleSummary}</p>
      {order.attentionReasons.length?<div className="mt-2"><AdminAttentionBadge reasons={order.attentionReasons}/></div>:null}
      <p className="mt-2 text-xs text-steel">Email: {order.emailStatusLabel}</p>
    </OrderCell>
    <div role="cell" className="self-end xl:self-start"><OrderLink href={href} label={`Details for ${order.orderNumber}`} className="rounded bg-ink px-2.5 font-bold text-white hover:bg-black">Details</OrderLink></div>
  </article>;
}

function OrderLink({href, label, className, children}:{href:string; label?:string; className:string; children:string}) {
  return <Link href={appRoute(href)} aria-label={label} className={`inline-flex min-h-11 items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-signal ${className}`}>
    {children}<LinkFeedback/>
  </Link>;
}

function OrderCell({heading,children}:{heading:string;children:React.ReactNode}){
  return <div role="cell" className="min-w-0">
    <p aria-hidden className="mb-1 text-xs font-medium text-steel xl:hidden">{heading}</p>{children}
  </div>;
}
