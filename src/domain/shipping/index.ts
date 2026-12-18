export type ShippingZone = 'auckland' | 'north-island' | 'south-island';
export type ShippingDestination = {country: string; postcode: string; city?: string; region?: string};
export type ShippingQuote = {amountMinor: number | null; zone: ShippingZone | null; remainingMinor: number};

export const shippingPolicy = {
  freeThresholdMinor: 5000,
  aucklandMinor: 300,
  northIslandMinor: 500,
  southIslandMinor: 900,
};

export function shippingZone(destination?: ShippingDestination): ShippingZone | null {
  if (!destination || destination.country !== 'NZ' || !/^\d{4}$/.test(destination.postcode)) return null;
  if (/^[789]/.test(destination.postcode)) return 'south-island';
  const prefix = Number(destination.postcode.slice(0, 2));
  const auckland = /^(auckland|auckland region)$/i.test(destination.region?.trim() ?? '')
    || /^(auckland|manukau|north shore|waitakere)$/i.test(destination.city?.trim() ?? '');
  // Postcode determines the island. Auckland's shared fringe postal areas
  // also require the address locality; a region label cannot override the island.
  if (prefix >= 6 && prefix <= 22) return 'auckland';
  if (prefix >= 23 && prefix <= 26 && auckland) return 'auckland';
  return 'north-island';
}

export function quoteShipping(merchandiseMinor: number, destination?: ShippingDestination): ShippingQuote {
  const remainingMinor = Math.max(0, shippingPolicy.freeThresholdMinor - merchandiseMinor);
  const zone = shippingZone(destination);
  if (remainingMinor === 0) return {amountMinor: 0, zone, remainingMinor};
  const amountMinor = zone === 'auckland' ? shippingPolicy.aucklandMinor
    : zone === 'north-island' ? shippingPolicy.northIslandMinor
      : zone === 'south-island' ? shippingPolicy.southIslandMinor : null;
  return {amountMinor, zone, remainingMinor};
}
