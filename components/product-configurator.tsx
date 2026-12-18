"use client";
import { useMemo, useState } from "react";
import {useCampaign,CampaignProductPrice} from "@/components/campaign";
import {campaignPrice} from "@/src/domain/campaign";
import { Check, Minus, Plus, ShoppingBag } from "lucide-react";
import {findMatchingVariant,getDefaultSelection} from '@/src/domain/storefront';
import {formatAttributeName} from '@/src/interface/format';
import type { Product, ProductAttributes, ProductVariant, SelectedAttributes } from '@/src/domain/storefront';
import { useCart } from "./cart";
import { useVehicleContext } from '@/components/vehicle-context';
import { vehicleCartAttributes } from '@/lib/domain/cart';
export function ProductConfigurator({ product, attributes, variants }: {
    product: Product;
    attributes: ProductAttributes;
    variants: ProductVariant[];
}) {
    useCampaign();
    product={...product,...campaignPrice(product)};
    const [selected, setSelected] = useState<SelectedAttributes>(() => getDefaultSelection(attributes));
    const [qty, setQty] = useState(1);
    const [added, setAdded] = useState(false);
    const {lines:{add:addItem}} = useCart();
    const { vehicle } = useVehicleContext();
    const selectedVariant = useMemo(() => findMatchingVariant(variants, selected), [selected, variants]);
    const variant = selectedVariant ? {...selectedVariant, ...campaignPrice({...selectedVariant, category:product.category})} : undefined;
    const available = Boolean(variant && variant.stock > 0);
    function handleAdd() {
        if (!variant || variant.stock <= 0)
            return;
        addItem({
            productId: product.id,
            variantId: variant.id,
            sku: variant.sku,
            name: product.name,
            category: product.category,
            qty,
            price: variant.price,
            compareAtPrice:variant.compareAtPrice,regularPrice:variant.regularPrice,
            imageUrl: product.images[0],
            bundleEligible: false,
            attributes: { ...variant.attributes, ...vehicleCartAttributes(vehicle) }
        });
        setAdded(true);
        window.setTimeout(() => setAdded(false), 1600);
    }
    return (<ProductPurchasePanel attributes={attributes} selected={selected} setSelected={setSelected} variant={variant} product={product} setQty={setQty} qty={qty} available={available} handleAdd={handleAdd} added={added}/>);
}


type ProductPurchasePanelProps={
  attributes:ProductAttributes;
  selected:SelectedAttributes;
  setSelected:React.Dispatch<React.SetStateAction<SelectedAttributes>>;
  variant:ProductVariant|undefined;
  product:Product;
  setQty:React.Dispatch<React.SetStateAction<number>>;
  qty:number;
  available:boolean;
  handleAdd:() => void;
  added:boolean;
};
function ProductPurchasePanel({attributes,selected,setSelected,variant,product,setQty,qty,available,handleAdd,added}:ProductPurchasePanelProps){
  return (<div className="space-y-4 rounded-lg border border-black/10 bg-white p-4 shadow-panel">
      {Object.entries(attributes).map(([key,values])=><AttributeOptions key={key} name={key} values={values}
        selected={selected[key]} choose={value=>setSelected(current=>({...current,[key]:value}))}/>)}

      <SelectedVariantSummary variant={variant} product={product}/>

      <ProductPurchaseControls setQty={setQty} qty={qty} available={available} handleAdd={handleAdd} added={added}/>
    </div>);
}


function AttributeOptions({name,values,selected,choose}:{name:string;values:ProductAttributes[string];selected:SelectedAttributes[string]|undefined;choose:(value:ProductAttributes[string][number])=>void}){
  if(values.length===1)return <dl className="flex justify-between gap-4 text-sm"><dt className="text-steel">{formatAttributeName(name)}</dt><dd className="font-semibold">{String(values[0])}</dd></dl>;
  return <fieldset>
    <legend className="text-sm font-bold">{formatAttributeName(name)}</legend>
    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">{values.map(value=>{
      const active=String(selected)===String(value);
      return <button key={String(value)} type="button" aria-pressed={active} onClick={()=>choose(value)}
        className={`min-h-11 rounded border px-3 text-sm font-bold ${active?'border-ink bg-ink text-white':'border-black/15 text-steel hover:border-ink'}`}>{String(value)}</button>;
    })}</div>
  </fieldset>;
}

type SelectedVariantSummaryProps={
  variant:ProductVariant | undefined;
  product:Product;
};
function SelectedVariantSummary({variant,product}:SelectedVariantSummaryProps){
  return (<div className="rounded bg-zinc-50 p-3">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-steel">SKU: <span className="font-mono text-ink">{variant?.sku ?? "No matching SKU"}</span></p>
          </div>
          <div className="text-right">
            <CampaignProductPrice product={{...product,...variant,category:product.category}}/>
            <p className="text-xs font-bold text-steel">
              {variant ? (variant.stock > 0 ? "In stock" : "Out of stock") : "Unavailable"}
            </p>
          </div>
        </div>
      </div>);
}


type ProductPurchaseControlsProps={
  setQty:React.Dispatch<React.SetStateAction<number>>;
  qty:number;
  available:boolean;
  handleAdd:() => void;
  added:boolean;
};
function ProductPurchaseControls({setQty,qty,available,handleAdd,added}:ProductPurchaseControlsProps){
  return (<div className="flex flex-col gap-3 sm:flex-row">
        <div className="grid h-12 grid-cols-3 rounded border border-black/10 bg-white sm:w-36">
          <button type="button" aria-label="Decrease quantity" onClick={() => setQty((value) => Math.max(1, value - 1))}>
            <Minus className="mx-auto h-4 w-4"/>
          </button>
          <div className="grid place-items-center font-black">{qty}</div>
          <button type="button" aria-label="Increase quantity" onClick={() => setQty((value) => value + 1)}>
            <Plus className="mx-auto h-4 w-4"/>
          </button>
        </div>
        <button type="button" disabled={!available} onClick={handleAdd} className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded bg-signal px-5 font-black text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-zinc-300">
          {added ? <Check className="h-5 w-5"/> : <ShoppingBag className="h-5 w-5"/>}
          {added ? "Added" : available ? "Add to cart" : "Out of stock"}
        </button>
      </div>);
}
