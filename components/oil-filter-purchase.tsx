"use client";

import { useState } from "react";
import {useCampaign} from "@/components/campaign";
import {campaignPrice} from "@/src/domain/campaign";
import { Check, Minus, Plus, ShoppingBag } from "lucide-react";
import { useCart } from "@/components/cart";
import type { OilFilterDetail } from "@/lib/oil-filter";
import type { VehicleContext } from '@/src/domain/vehicle';
import { vehicleCartAttributes } from '@/lib/domain/cart';
import { useVehicleContext } from '@/components/vehicle-context';
import { sameVehicleContext } from '@/src/domain/vehicle';

export function OilFilterPurchase({ detail, vehicle, vehicleFitmentStatus, vehicleFitmentCondition }: { detail: OilFilterDetail; vehicle?: VehicleContext | null; vehicleFitmentStatus?: string; vehicleFitmentCondition?:string }) {
  useCampaign();
  detail={...detail,variant:{...detail.variant,...campaignPrice({...detail.variant,category:'filter'})}};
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

  return <OilFilterPurchasePanel detail={detail} quantity={quantity} setQuantity={setQuantity} available={available} added={added} addToCart={addToCart}/>;
}
type OilFilterPurchasePanelProps = {
  detail: OilFilterDetail;
  quantity: number;
  setQuantity: React.Dispatch<React.SetStateAction<number>>;
  available: boolean;
  added: boolean;
  addToCart: () => void;
};
function OilFilterPurchasePanel({detail, quantity, setQuantity, available, added, addToCart}: OilFilterPurchasePanelProps) {
  return (
    <section className="rounded-lg border border-black/10 bg-white p-5 shadow-panel">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="grid h-12 grid-cols-3 rounded border border-black/10 bg-white sm:w-36">
          <button type="button" aria-label="Decrease quantity" onClick={() => setQuantity((value) => Math.max(1, value - 1))}>
            <Minus className="mx-auto h-4 w-4" />
          </button>
          <div className="grid place-items-center font-black" aria-live="polite">{quantity}</div>
          <button type="button" aria-label="Increase quantity" disabled={quantity >= detail.commercial.maxQuantity} onClick={() => setQuantity((value) => Math.min(detail.commercial.maxQuantity, value + 1))}>
            <Plus className="mx-auto h-4 w-4" />
          </button>
        </div>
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
    </section>
  );
}
