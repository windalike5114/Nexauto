import Link from 'next/link';
import {orderMoney,orderProgress,reorderProductHref,type CustomerOrderDetail} from '@/src/interface/account-orders';
import type {OrderView} from './use-order-details';

export function OrderDetailContent({order,view}:{order:CustomerOrderDetail;view:Exclude<OrderView,'invoice'>}){
  if(view==='tracking')return <div className="space-y-3 text-sm">
    <p className="font-bold">{orderProgress(order)}</p>
    <p className="text-steel">Carrier tracking has not been recorded for this order.</p>
    <Link href="/contact" className="inline-flex min-h-11 items-center font-bold underline">Contact us</Link>
  </div>;
  if(view==='reorder')return <div className="space-y-3">
    <ul className="divide-y divide-black/10">{order.items.map((item,index)=><li key={`${item.sku}-${index}`} className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0 flex-1"><p className="break-words text-sm font-bold">{item.name}</p><p className="break-all text-xs text-steel">{item.sku} · ×{item.quantity}</p></div>
      <Link href={reorderProductHref(item.sku)} className="inline-flex min-h-11 items-center rounded border border-black/15 bg-white px-3 text-sm font-bold">Choose options</Link>
    </li>)}</ul>
    {!order.items.length?<p className="text-sm text-steel">No products are recorded for this order.</p>:null}
    <Link href="/shop" className="inline-flex min-h-11 items-center text-sm font-bold underline">Shop all parts</Link>
  </div>;
  return <OrderLineDetails order={order}/>;
}

function OrderLineDetails({order}:{order:CustomerOrderDetail}){
  return <div className="space-y-4 text-sm">
    <ul className="divide-y divide-black/10">{order.items.map((item,index)=><li key={`${item.sku}-${index}`} className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0"><p className="break-words font-bold">{item.name}</p><p className="break-all text-xs text-steel">{item.sku}</p>
        <p className="mt-1 text-steel">{item.quantity} × {orderMoney(item.unitPrice,order.currency)}</p></div>
      <p className="shrink-0 font-bold">{orderMoney(item.lineTotal,order.currency)}</p>
    </li>)}</ul>
    {!order.items.length?<p className="text-steel">No products are recorded for this order.</p>:null}
    <div className="flex justify-between gap-3 border-t border-black/10 pt-3 font-bold"><span>Order total ({order.currency})</span><span>{orderMoney(order.total,order.currency)}</span></div>
    {order.shippingAddress.length?<div><h5 className="font-bold">Delivery address</h5><address className="mt-2 break-words not-italic text-steel">{order.shippingAddress.map((line,index)=><div key={index}>{line}</div>)}</address></div>:null}
  </div>;
}
