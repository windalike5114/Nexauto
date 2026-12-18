'use client';
import {useCallback,useEffect,useState} from 'react';
import type {CartItem} from '@/src/domain/storefront';
import {addCartLine,cartLineId,changeCartQuantity,normalizeCartLine} from '@/src/domain/cart';
import {decodeStoredCart,readCartStorage,writeCartStorage,invalidateCheckoutRequest,clearCheckoutResumeRequest} from '@/src/interface/cart';
import {useCommercialCartRefresh} from '../use-commercial-cart-refresh';
import {cartMarketing} from '@/src/interface/marketing';
import {trackSiteEvent} from '@/src/interface/site-analytics';
export function useCartLines(active:boolean){
  const [items,setItems]=useState<CartItem[]>([]),[ready,setReady]=useState(false);
  const [recent,setRecent]=useState<CartItem|null>(null);
  const availability=useCommercialCartRefresh(items,setItems,active);
  useEffect(()=>{setItems(decodeStoredCart(readCartStorage('nexauto-cart')));setReady(true);},[]);
  useEffect(()=>{if(ready)writeCartStorage('nexauto-cart',JSON.stringify(items));},[items,ready]);
  useEffect(()=>{if(ready&&!items.length)clearCheckoutResumeRequest();},[items.length,ready]);
  const add=useCallback((item:CartItem)=>{
    invalidateCheckoutRequest();
    const normalized=normalizeCartLine(item);
    setRecent(normalized);
    setItems(current=>addCartLine(current,item));
    cartMarketing('AddToCart',[normalized]);
  },[]);
  const replace=useCallback((next:CartItem[])=>{
    invalidateCheckoutRequest();clearCheckoutResumeRequest();setRecent(null);setItems(next.map(normalizeCartLine));
  },[]);
  const quantity=useCallback((id:string,qty:number)=>{invalidateCheckoutRequest();setItems(current=>changeCartQuantity(current,id,qty));},[]);
  const remove=useCallback((id:string)=>{
    invalidateCheckoutRequest();
    setItems(current=>current.filter(item=>cartLineId(item)!==id));
    trackSiteEvent('remove_from_cart');
  },[]);
  const clear=useCallback(()=>{invalidateCheckoutRequest();clearCheckoutResumeRequest();setItems([]);setRecent(null);writeCartStorage('nexauto-cart','[]');},[]);
  return {items,count:items.reduce((sum,item)=>sum+item.qty,0),recent,add,replace,quantity,remove,clear,availability,ready};
}
