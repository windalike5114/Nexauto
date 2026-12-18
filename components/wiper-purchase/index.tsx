'use client';
import {useState} from 'react';
import {useCampaign} from '@/components/campaign';
import {campaignPrice} from '@/src/domain/campaign';
import {Check,ShoppingBag} from 'lucide-react';
import {formatMoney} from '@/src/interface/format';
import {getWiperSetPreviewImage} from '@/lib/wiper-product-images';
import type {WiperSet,WiperRearAddon} from '@/src/domain/storefront';
import {sameVehicleContext,type VehicleContext} from '@/src/domain/vehicle';
import {wiperCartLines} from '@/src/domain/cart';
import {useCart} from '../cart';
import {useVehicleContext} from '../vehicle-context';
type WiperPurchaseProps={pair:WiperSet;rear:WiperRearAddon|null;rearFits?:boolean;checkedVehicle:VehicleContext|null;status:string;condition?:string};
export function WiperPurchase(props:WiperPurchaseProps){
  useCampaign();
  props={...props,pair:{...props.pair,...campaignPrice({...props.pair,frontPair:props.pair.setType==='front_pair'})}};
  const [excludedRearId,setExcludedRearId]=useState<string|null>(null),[added,setAdded]=useState(false);
  const {lines:cart}=useCart(),{vehicle}=useVehicleContext();
  const selectedRear=sameVehicleContext(vehicle,props.checkedVehicle)?props.rear:null;
  const rear=selectedRear?{...selectedRear,...campaignPrice({...selectedRear,sku:`WPR${selectedRear.rearLengthIn}`})}:null;
  const withRear=Boolean(rear&&excludedRearId!==rear.id&&(rear.inventoryQuantity??0)>0);
  const lines=wiperCartLines({...props,rear,includeRear:withRear,vehicle,imageUrl:getWiperSetPreviewImage(props.pair)});
  const total=props.pair.price+(withRear&&rear?rear.price:0);
  function add(){
    if(!lines.length)return;
    lines.forEach(cart.add);setAdded(true);window.setTimeout(()=>setAdded(false),1600);
  }
  return <section className="rounded-lg border border-black/10 bg-white p-4 shadow-panel sm:p-5">
    {rear?<RearBladeOption rear={rear} included={withRear} change={included=>setExcludedRearId(included?null:rear.id)}/>:null}
    <button type="button" disabled={!lines.length} onClick={add} className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded bg-signal px-4 py-3 text-sm font-black text-white hover:bg-red-700 disabled:bg-zinc-300 sm:text-base">
      {added?<Check className="h-5 w-5"/>:<ShoppingBag className="h-5 w-5"/>}
      {!lines.length?'Out of stock':added?'Added':`${withRear?'Add Front + Rear':props.pair.setType==='front_single'?'Add Front Blade':'Add Front Pair'} - ${formatMoney(total)}`}
    </button>
    
  </section>;
}
function RearBladeOption({rear,included,change}:{rear:WiperRearAddon;included:boolean;change:(value:boolean)=>void}){
  return <label className="flex cursor-pointer items-start gap-3 rounded border border-black/10 bg-zinc-50 p-3">
    <input type="checkbox" checked={included} disabled={(rear.inventoryQuantity??0)<1} onChange={event=>change(event.target.checked)} className="mt-1 h-4 w-4 accent-red-600"/>
    <span><span className="block text-sm font-black">Add rear blade</span>
      <span className="mt-1 block text-sm font-bold leading-6 text-steel">{rear.rearLengthIn}&quot; / {Math.round(rear.rearLengthIn*25.4)} mm - {rear.compareAtPrice&&rear.compareAtPrice>rear.price?<del className="mr-2 font-normal">{formatMoney(rear.compareAtPrice)}</del>:null}{formatMoney(rear.price)}</span>
      {rear.inventoryQuantity===0?<span className="mt-1 block text-sm font-bold text-steel">Out of stock</span>:null}
    </span>
  </label>;
}
