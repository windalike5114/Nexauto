import type { InventoryOffer } from './entity';

export function isBladeStockUnit(key: string) {
  return /^warehouse:(front|rear)-blade-[1-9][0-9]?$/.test(key);
}

export function validWiperStockOffer(offer: InventoryOffer) {
  const required = new Map<string, number>();
  if (/^WPFP00[1-9]\d$/.test(offer.sku)) {
    required.set(`warehouse:front-blade-${Number(offer.sku.slice(6))}`,1);
  } else if (/^WPFP\d{4}$/.test(offer.sku)) {
    for (const length of [offer.sku.slice(4, 6), offer.sku.slice(6, 8)]) {
      const key = `warehouse:front-blade-${Number(length)}`;
      required.set(key, (required.get(key) ?? 0) + 1);
    }
  } else if (/^WPR\d{1,2}$/.test(offer.sku)) {
    required.set(`warehouse:rear-blade-${Number(offer.sku.slice(3))}`, 1);
  } else return false;
  const provided = new Map<string, number>();
  for (const component of offer.components) {
    if (!isBladeStockUnit(component.unitKey) || !Number.isSafeInteger(component.quantity) || component.quantity < 1) return false;
    provided.set(component.unitKey, (provided.get(component.unitKey) ?? 0) + component.quantity);
  }
  return provided.size === required.size && [...required].every(([key, count]) => provided.get(key) === count);
}
