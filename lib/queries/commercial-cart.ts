import type { CartItem } from '@/src/domain/storefront';
import {ProductUnavailableError} from "@/lib/domain/checkout";
import { trustedCommercialLine } from '@/src/interface/commerce';
import type { makeCommercialAccess } from '@/src/application/commerce';

export async function resolveCommercialCart(items: CartItem[], injectedAccess?: Pick<ReturnType<typeof makeCommercialAccess>,'cart'>) {
  const commercialAccess = injectedAccess ?? (await import('@/src/infrastructure/di/commerce')).commercialAccess;
  const result = await commercialAccess.cart(items);
  if (!result.ok) throw new ProductUnavailableError('One or more products are unavailable. Please refresh your cart.');
  const trusted=new Map<number,CartItem>();
  for(const [index,offer] of result.value){
    const line = items[index];
    if(line)trusted.set(index,{...trustedCommercialLine(line,offer),...(line.lineId?{lineId:line.lineId}:{})});
  }
  return trusted;
}
