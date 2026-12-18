import {z} from 'zod';
import {CheckoutReceipt} from '@/components/checkout/receipt';
import {readCheckoutCompletion} from '@/src/infrastructure/di/checkout-completion';
import { confirmedMarketingPurchase } from '@/src/infrastructure/di/marketing';
import { MarketingEventTracker } from '@/components/marketing';
export const dynamic = "force-dynamic";
export const revalidate = 0;
const sessionParameter=z.string().regex(/^cs_(?:live|test)_[A-Za-z0-9]{1,240}$/).optional();
export default async function CheckoutSuccessPage({searchParams}:{searchParams:Promise<{session_id?:string|string[]}>}){
  const parsed=sessionParameter.safeParse((await searchParams).session_id);
  const result=await readCheckoutCompletion(parsed.success?parsed.data:undefined);
  const state=result.ok?result.value:{paymentConfirmed:false,session:null,order:null,signedIn:false};
  return <><CheckoutReceipt state={state}/><MarketingEventTracker event={confirmedMarketingPurchase(state)}/></>;
}
