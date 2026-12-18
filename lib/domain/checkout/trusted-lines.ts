import type {CartItem,WiperSet,WiperRearAddon} from '@/src/domain/storefront';
import {frontWiperAttributes,wiperReferencePrice} from '@/src/domain/storefront';
import type {CheckoutVariantRow} from '@/src/domain/storefront-read';
import {resolveTrustedBulbCartItem} from '@/src/domain/bulbs';
import {ProductUnavailableError} from './errors';
import {campaignPrice} from '@/src/domain/campaign';

export function trustedVariant(item:CartItem,variant:CheckoutVariantRow|undefined):CartItem {
  if(!variant||variant.product_id!==item.productId||!variant.active)
    throw new ProductUnavailableError('Cart item is no longer available.');
  if(variant.category_slug==='bulb'&&/^NBL\d{4}$/.test(variant.sku)){
    const bulb=resolveTrustedBulbCartItem(item,variant);
    if(!bulb)throw new ProductUnavailableError('Bulb quantity is unavailable.');
    return {...bulb, ...campaignPrice({price:bulb.price,sku:bulb.sku,category:'bulb'})};
  }
  if(variant.stock<item.qty)throw new ProductUnavailableError(`Not enough stock for ${variant.sku}`);
  return {...item,name:variant.product_name,category:variant.category_slug,sku:variant.sku,compareAtPrice:undefined,regularPrice:undefined,
    ...campaignPrice({price:Number(variant.price),category:variant.category_slug,sku:variant.sku}),attributes:variant.attributes,bundleEligible:false};
}

export function trustedFrontPair(item:CartItem,set:WiperSet|undefined):CartItem {
  if(!set?.purchasable||(set.inventoryQuantity??0)<item.qty)
    throw new ProductUnavailableError('Front wiper is unavailable.');
  const current=campaignPrice({...set,frontPair:set.setType==='front_pair',compareAtPrice:set.compareAtPrice??wiperReferencePrice(set.sku)});
  const attributes={...item.attributes};
  if(set.setType==='front_single')delete attributes.passenger_length;
  return {...item,name:set.name,category:'wiper',sku:set.sku,price:current.price,compareAtPrice:current.compareAtPrice,regularPrice:current.regularPrice,bundleEligible:set.setType!=='front_single',
    bundleCategory:set.setType==='front_single'?'front-wiper-single':'front-wiper-pair',attributes:{...attributes,...frontWiperAttributes(set)}};
}

export function trustedRearBlade(item:CartItem,rear:WiperRearAddon|undefined):CartItem {
  if(!rear?.active||(rear.inventoryQuantity??0)<item.qty)
    throw new ProductUnavailableError('Rear wiper blade is unavailable.');
  const sku=`WPR${rear.rearLengthIn}`;
  const current=campaignPrice({...rear,sku});
  return {...item,name:rear.name,category:'wiper',sku,price:current.price,compareAtPrice:current.compareAtPrice,regularPrice:current.regularPrice,
    bundleEligible:false,attributes:{...item.attributes,rear_length:`${rear.rearLengthIn}"`}};
}

export function trustedLegacyBulb(item:CartItem,variants:CheckoutVariantRow[]):CartItem {
  const variant=variants.find(entry=>entry.sku===item.variantId);
  const bulb=variant?resolveTrustedBulbCartItem(item,variant):null;
  if(!bulb)throw new ProductUnavailableError('Bulb is no longer available.');
  return {...bulb, ...campaignPrice({price:bulb.price,sku:bulb.sku,category:'bulb'})};
}
