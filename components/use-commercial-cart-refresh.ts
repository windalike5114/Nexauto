'use client';
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { CartItem } from '@/src/domain/storefront';
import { requestCartRefresh } from '@/src/interface/commerce';
import { usePathname } from 'next/navigation';

const identity = (items: CartItem[]) => JSON.stringify(items.map(({productId,variantId,qty,sku}) => ({productId,variantId,qty,sku})));

export function useCommercialCartRefresh(items: CartItem[], setItems: Dispatch<SetStateAction<CartItem[]>>, active:boolean) {
  const key = identity(items);
  const [attempt,setAttempt]=useState(0);
  const lookupKey = `${usePathname()}:${key}:${attempt}`;
  const latest = useRef(items);
  useEffect(() => { latest.current = items; }, [items]);
  const [state,setState] = useState({key:'',error:'',notice:''});
  useEffect(() => {
    if (!active || !items.length) return;
    const controller = new AbortController();
    requestCartRefresh(JSON.parse(key),controller.signal)
      .then(data => {
        if (controller.signal.aborted) return;
        const unavailable = data.lines.some(line => line.managed && !line.available);
        if (identity(latest.current) !== key) return;
        const changed = latest.current.some((item,index) => {
          const update = data.lines.find(line => line.index === index)?.item;
          return update !== undefined && item.price !== update.price;
        });
        setItems(current => {
          if (identity(current) !== key) return current;
          return current.map((item,index) => {
            const update = data.lines.find(line => line.index === index)?.item;
            if (!update) return item;
            return {...item,...update};
          });
        });
        setState({key:lookupKey,error:unavailable?'Some products are unavailable in the requested quantity. Review your cart before checkout.':'',notice:changed?'Prices updated to the current catalogue.':''});
      }).catch(() => {
        if (!controller.signal.aborted) setState({key:lookupKey,error:'Product availability could not be refreshed. Please retry.',notice:''});
      });
    return () => controller.abort();
  // Identity changes (including quantity) trigger a fresh read; price-only updates do not loop.
  },[active,key,lookupKey,setItems,items.length]);
  return {commercialRefreshing:active&&items.length>0&&state.key!==lookupKey,commercialError:active&&items.length?state.error:'',commercialNotice:active&&items.length?state.notice:'',retry:()=>setAttempt(value=>value+1)};
}
