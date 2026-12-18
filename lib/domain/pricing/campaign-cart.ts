import type {CartItem} from '@/src/domain/storefront';
import {wiperReferencePrice} from '@/src/domain/storefront';
import {campaignPrice,campaignState,campaignPercent} from '@/src/domain/campaign';

export function currentCartItem(item:CartItem):CartItem {
  const reference = /^WPFP\d+$/.test(item.sku) || item.productId==='wiper_set' ? item.compareAtPrice ?? wiperReferencePrice(item.sku) : item.compareAtPrice;
  return {...item,...campaignPrice({...item,compareAtPrice:reference,frontPair:item.productId==='wiper_set'||item.bundleCategory==='front-wiper-pair'})};
}
export function campaignCartTotals(items:CartItem[]) {
  const current = items.map(currentCartItem);
  const productsSubtotal = current.reduce((sum,item)=>sum+Math.round((campaignPercent({...item,frontPair:item.productId==='wiper_set'})>0?item.compareAtPrice??item.price:item.price)*100)*item.qty,0)/100;
  const subtotal = current.reduce((sum,item)=>sum+Math.round(item.price*100)*item.qty,0)/100;
  return {productsSubtotal,subtotal,campaignDiscount:Math.round((productsSubtotal-subtotal)*100)/100,
    bundleDiscount:0,eligiblePairQuantity:0,bundleLabel:'',bundleProgressMessage:'',bundleApplied:false};
}
export function cartHasCampaign(items:CartItem[]) {
  return campaignState().active && items.some(item=>campaignPercent({...item,frontPair:item.productId==='wiper_set'})>0);
}
export function cartLineAmounts(item:CartItem) {
  const current=currentCartItem(item);
  const total=Math.round(current.price*100)*current.qty/100;
  const reference=cartHasCampaign([current]) && current.compareAtPrice
    ? Math.round(current.compareAtPrice*100)*current.qty/100 : undefined;
  return {total,reference:reference!==undefined&&reference>total?reference:undefined};
}
