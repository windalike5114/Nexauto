"use client";

import { useState } from "react";
import {useCampaign} from "@/components/campaign";
import {campaignPrice} from "@/src/domain/campaign";
import { Check, Minus, Plus, ShoppingBag } from "lucide-react";
import { ProductVehicleFitment } from '@/components/product-vehicle-fitment';
import { useVehicleContext } from '@/components/vehicle-context';
import { sameVehicleContext } from '@/src/domain/vehicle';
import { useCart } from "@/components/cart";
import type { BrakePadDetail } from "@/lib/brake-pad";
import type { VehicleContext } from '@/src/domain/vehicle';
import { vehicleCartAttributes } from '@/lib/domain/cart';

type VehicleFitmentStatus = "not-selected" | "fits" | "conditional" | "not-listed" | "unavailable";

export function BrakePadPurchase({
  detail,
  vehicleFitmentStatus,
  vehicleFitmentCondition,
  vehicle
}: {
  detail: BrakePadDetail;
  vehicleFitmentStatus: VehicleFitmentStatus;
  vehicleFitmentCondition?:string;
  vehicleLabel: string;
  vehicle?: VehicleContext | null;
}) {
  useCampaign();
  detail={...detail,variant:{...detail.variant,...campaignPrice({...detail.variant,category:'brake-pad'})}};
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const {lines:{add:addItem}} = useCart();
  const { vehicle: currentVehicle } = useVehicleContext();
  const available = detail.commercial.purchasable && quantity <= detail.commercial.maxQuantity;
  function addToCart() {
    if (!available) return;
    addItem({
      productId: detail.product.id,
      variantId: detail.variant.id,
      sku: detail.variant.sku,
      name: detail.title,
      category: detail.product.category,
      qty: quantity,
      price: detail.variant.price,
    compareAtPrice:detail.variant.compareAtPrice, regularPrice:detail.variant.regularPrice,
      imageUrl: detail.imageUrl,
      attributes: { ...detail.variant.attributes, ...vehicleCartAttributes(currentVehicle,sameVehicleContext(currentVehicle,vehicle??null)?vehicleFitmentStatus:'unavailable',vehicleFitmentCondition) }
    });
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1600);
  }

  return (
    <BrakePadPurchasePanel setQuantity={setQuantity} quantity={quantity} detail={detail} available={available} addToCart={addToCart} added={added} vehicle={vehicle} vehicleFitmentStatus={vehicleFitmentStatus} vehicleFitmentCondition={vehicleFitmentCondition}/>
  );
}


type BrakePadPurchaseControlsProps={
  setQuantity:React.Dispatch<React.SetStateAction<number>>;
  quantity:number;
  detail:BrakePadDetail;
};
function BrakePadPurchaseControls({setQuantity,quantity,detail}:BrakePadPurchaseControlsProps){
  return (<div className="grid h-12 grid-cols-3 rounded border border-black/10 bg-white sm:w-36">
          <button type="button" aria-label="Decrease quantity" onClick={() => setQuantity((value) => Math.max(1, value - 1))}>
            <Minus className="mx-auto h-4 w-4" />
          </button>
          <div className="grid place-items-center font-black" aria-live="polite">{quantity}</div>
          <button type="button" aria-label="Increase quantity" disabled={quantity >= detail.commercial.maxQuantity} onClick={() => setQuantity((value) => Math.min(detail.commercial.maxQuantity, value + 1))}>
            <Plus className="mx-auto h-4 w-4" />
          </button>
        </div>);
}


type BrakePadPurchasePanelProps={
  setQuantity:React.Dispatch<React.SetStateAction<number>>;
  quantity:number;
  detail:BrakePadDetail;
  available:boolean;
  addToCart:() => void;
  added:boolean;
  vehicle:VehicleContext | null | undefined;
  vehicleFitmentStatus:VehicleFitmentStatus;
  vehicleFitmentCondition:string | undefined;
};
function BrakePadPurchasePanel({setQuantity,quantity,detail,available,addToCart,added,vehicle,vehicleFitmentStatus,vehicleFitmentCondition}:BrakePadPurchasePanelProps){
  return (<section className="rounded-lg border border-black/10 bg-white p-5 shadow-panel">
      <div className="flex flex-col gap-3 sm:flex-row">
        <BrakePadPurchaseControls setQuantity={setQuantity} quantity={quantity} detail={detail}/>
        <button
          type="button"
          disabled={!available}
          onClick={addToCart}
          className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded bg-signal px-5 font-black text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-zinc-300 disabled:text-zinc-600"
        >
          {added ? <Check className="h-5 w-5" /> : <ShoppingBag className="h-5 w-5" />}
          {detail.commercial.inventoryQuantity===0 ? "Out of stock" : added ? "Added" : available ? "Add to Cart" : "Ordering unavailable"}
        </button>
      </div>
      <div className="mt-3"><ProductVehicleFitment checkedVehicle={vehicle??null} status={vehicleFitmentStatus} condition={vehicleFitmentCondition}/></div>
    </section>);
}
