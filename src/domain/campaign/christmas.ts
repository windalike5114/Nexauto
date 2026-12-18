export const christmas = {
  id: 'christmas-2026',
  start: Date.parse('2026-11-30T11:00:00Z'),
  end: Date.parse('2026-12-24T11:00:00Z'),
  label: 'Christmas Deals',
  dates: '1–24 December 2026',
  frontPairMinor: 5340,
  bulbPercent: 20,
  combinedBulbPercent: 30,
  generalBulbPercent: 30,
  combinedGeneralBulbPercent: 40,
  minimumBulbMinor: 2000,
};

// User-approved common-model tier; this is not a claim about historical sales.
export const christmasCoreBulbSkus: readonly string[] = [
  'NBL5001', 'NBL5002', 'NBL5004', 'NBL5005',
  'NBL5013', 'NBL5014', 'NBL5015', 'NBL5017', 'NBL5018', 'NBL5019',
  'NXLB-H11-4P-LP',
];
export type ChristmasBulbProduct = {sku?: string; category?: string; price?: number; regularPrice?: number};

export function isChristmasFrontPair(product: {sku?: string; frontPair?: boolean}) {
  if (product.sku) return /^WPFP(?!00)\d{4}$/.test(product.sku);
  return product.frontPair === true;
}

export function isChristmasBulb(product: ChristmasBulbProduct = {}) {
  const regular = product.regularPrice ?? product.price;
  const bulb = ['bulb', 'bulbs'].includes(product.category ?? '') || /^(?:NBL\d{4}|NXLB-[A-Z0-9-]+)$/.test(product.sku ?? '');
  return bulb && regular !== undefined && Number.isFinite(regular)
    && Math.round(regular * 100) >= christmas.minimumBulbMinor;
}

export function christmasBulbPercent(product: ChristmasBulbProduct, withFrontPair = false) {
  if (!isChristmasBulb(product)) return 0;
  const core = christmasCoreBulbSkus.includes(product.sku ?? '');
  if (core) return withFrontPair ? christmas.combinedBulbPercent : christmas.bulbPercent;
  return withFrontPair ? christmas.combinedGeneralBulbPercent : christmas.generalBulbPercent;
}
