import type {CartItem} from '../storefront';
export {wiperCartLines} from './wiper-lines';
export type {WiperPurchaseSelection} from './wiper-lines';
export function cartLineId(item:CartItem){
  return item.lineId??[item.productId,item.variantId,item.sku,String(item.attributes.vehicle_application_id??''),
    String(item.attributes.vehicle_fitment_application_id??''),String(item.attributes.vehicle??''),
    Object.keys(item.attributes).sort().map(key=>`${key}:${String(item.attributes[key])}`).join(';')].join('|');
}
export function normalizeCartLine(item:CartItem):CartItem{
  const line={...item,qty:Math.min(99,Math.max(1,Math.floor(Number(item.qty)||1))),
    bundleEligible:item.bundleEligible??item.productId==='wiper_set',
    bundleCategory:item.bundleCategory??(item.productId==='wiper_set'?'front-wiper-pair':undefined)};
  return {...line,lineId:cartLineId(line)};
}
export function addCartLine(items:CartItem[],item:CartItem){
  const line=normalizeCartLine(item),found=items.some(entry=>cartLineId(entry)===line.lineId);
  if(!found)return items.length<100?[...items,line]:items;
  return items.map(entry=>cartLineId(entry)===line.lineId?{...entry,qty:Math.min(99,entry.qty+line.qty)}:entry);
}
export function changeCartQuantity(items:CartItem[],lineId:string,qty:number){
  if(!Number.isFinite(qty))return items;
  return items.map(item=>cartLineId(item)===lineId?{...item,qty:Math.min(99,Math.max(1,Math.floor(qty)))}:item);
}
