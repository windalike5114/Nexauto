import { z } from 'zod';
import type { FitmentProduct } from '../../domain/fitment';
const entry = z.object({ sku:z.string().min(1),variantId:z.string().optional(),category:z.string(),attributes:z.record(z.string(),z.array(z.string())) });
export function catalogueFitmentProduct(input: unknown): FitmentProduct {
  const value = entry.parse(input);
  const length = (key: string) => {
    const text = value.attributes[key]?.[0] ?? '';
    return /^\d+(?:\.\d+)?[″"]$/.test(text) ? Number(text.slice(0,-1)) : 0;
  };
  return { sku:value.sku,variantId:value.variantId,category:value.category,positions:value.attributes.position,
    ...(value.category==='wipers' ? value.attributes.rear_length ? {rearLength:length('rear_length')} : value.attributes.front_blade_count?.[0]==='1' ? {frontSingle:length('driver_length')} : {frontPair:[length('driver_length'),length('passenger_length')]} : {}) };
}
