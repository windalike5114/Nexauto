import 'server-only';
import type { CommercialOffer } from '@/src/domain/commerce';

// Legacy integration boundary: request-local calls stay fresh after admin edits.
export async function getCommercialOffers(skus: string[]): Promise<CommercialOffer[]> {
  const { commercialAccess } = await import('@/src/infrastructure/di/commerce');
  const result = await commercialAccess.offers(skus);
  if (!result.ok) throw new Error('Commercial catalogue is temporarily unavailable.');
  return result.value;
}
export async function getCommercialOffer(sku: string) {
  return (await getCommercialOffers([sku])).find(offer => offer.sku === sku) ?? null;
}
