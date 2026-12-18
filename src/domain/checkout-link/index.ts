import type { CartItem, WiperSet } from '../storefront';
import type { VehicleContext, VehicleModel, VehicleOption, VehicleApplication } from '../vehicle';
import { groupFriendlyApplications, sharedVehicleDetails } from '../fitment';
import { cartLineId } from '../cart';

export type CheckoutLinkRequest = {
  sku: string; qty: number; makeId: string; modelId: string; year: number; applicationIds: string[];
};
export type CheckoutLinkSelection = { vehicle: VehicleContext; items: CartItem[] };
export type CheckoutLinkError = { code: 'VEHICLE_UNAVAILABLE' | 'PRODUCT_UNAVAILABLE' | 'FITMENT_UNCONFIRMED' | 'LINK_UNAVAILABLE' };

export function checkoutLinkVehicle(request: CheckoutLinkRequest, makes: VehicleOption[], models: VehicleModel[], applications: VehicleApplication[]): VehicleContext | null {
  const make = makes.find(row => row.id === request.makeId);
  const model = models.find(row => row.modelIds.includes(request.modelId));
  const members = applications.filter(row => request.applicationIds.includes(row.id));
  const groups = groupFriendlyApplications(members), group = groups[0];
  if (!make || !model || !members.length || members.length !== request.applicationIds.length || groups.length !== 1 || !group) return null;
  const exact = members.length === 1 ? members[0] : undefined;
  return {
    makeId: make.id, modelId: request.modelId, year: String(request.year), make: make.name, model: model.name,
    applicationId: exact?.id, applicationIds: members.map(row => row.id), variantGroup: exact ? undefined : group.id,
    generationId: exact?.seriesId ?? undefined, variantId: exact?.variantId,
    ...sharedVehicleDetails(members), versionLabel: group.name, bodyConfiguration: group.name,
  };
}

export function checkoutLinkProductAvailable(product: WiperSet | null, quantity: number): product is WiperSet {
  return Boolean(product?.purchasable && product.active && product.checkoutEnabled && product.commerceStatus === 'active'
    && Number.isSafeInteger(quantity) && quantity >= 1 && quantity <= 99 && (product.inventoryQuantity ?? 0) >= quantity);
}

export function checkoutLinkNeedsConfirmation(current: CartItem[], selection: CheckoutLinkSelection) {
  if (!current.length) return false;
  return current.length !== selection.items.length || current.some(item => !selection.items.some(next => cartLineId(next) === cartLineId(item) && next.qty === item.qty));
}
