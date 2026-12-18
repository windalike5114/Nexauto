import type { FitmentProduct, ProductFitment } from './types';

export function productFitmentPositions(ids: string[], product: FitmentProduct, rows: ProductFitment[]) {
  if (product.category !== 'bulbs' || !ids.length || !product.variantId) return [];
  const selected = new Set(ids);
  const evidence = rows.filter(row => selected.has(row.applicationId) && row.variantId === product.variantId);
  const candidates = [...new Set(evidence.map(row => row.position.trim()).filter(Boolean))];
  // A vehicle group may contain several configurations. Only shared positions are confirmed.
  return candidates.filter(position => ids.every(id => evidence.some(row => row.applicationId === id && row.position.trim() === position))).sort();
}
