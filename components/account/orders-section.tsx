import {PackageCheck} from 'lucide-react';
import {formatMoney} from '@/src/interface/format';
import type {AccountOrder} from '@/src/interface/account';
import {EmptyState,Panel} from './account-ui';
import {OrderActions} from '../account-orders';

export function OrdersSection({orders,userId}:{orders:AccountOrder[];userId:string}){
  return <Panel title="Orders" icon={<PackageCheck className="h-5 w-5"/>} className="mt-6">
    {orders.length?<div className="grid gap-4">{orders.map(order=><OrderCard key={order.id} order={order} userId={userId}/>)}</div>:<EmptyState text="No orders yet."/>}
  </Panel>;
}

function OrderCard({order,userId}:{order:AccountOrder;userId:string}){
  return <article className="rounded-lg border border-black/10 p-4 sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h3 className="break-all font-mono text-lg font-bold">Order {order.orderNumber}</h3>
        <time dateTime={order.orderDate} className="mt-1 block text-sm text-steel">{new Date(order.orderDate).toLocaleDateString('en-NZ')}</time>
      </div>
      <p className="text-xl font-black">{formatMoney(order.total)}</p>
    </div>
    <div className="mt-4">
      <span className="inline-flex rounded bg-zinc-100 px-3 py-1 text-sm font-bold text-ink">{order.status}</span>
      <p className="mt-2 text-sm leading-6 text-steel">{order.statusDescription}</p>
    </div>
    <OrderFacts order={order}/>
    <OrderActions orderId={order.id} userId={userId}/>
  </article>;
}

function OrderFacts({order}:{order:AccountOrder}){
  const fields=[['Vehicle',order.vehicle??'Not attached'],['Payment',formatOrderStatus(order.paymentStatus)],
    ['Fulfilment',formatOrderStatus(order.fulfillmentStatus??'pending')],['Products',order.products.join(', ')||'No products']];
  return <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-black/10 pt-4">
    {fields.map(([label,value])=><div key={label} className={label==='Products'||label==='Vehicle'?'col-span-2':''}>
      <dt className="text-xs font-medium text-steel">{label}</dt><dd className="mt-1 text-sm font-semibold">{value}</dd>
    </div>)}
  </dl>;
}

function formatOrderStatus(status:string){
  return status.split('_').map(part=>part.charAt(0).toUpperCase()+part.slice(1)).join(' ');
}
