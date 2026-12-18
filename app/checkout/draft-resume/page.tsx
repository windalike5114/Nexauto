import {cookies} from 'next/headers';
import type {Metadata} from 'next';
import {readDraftReturn} from '@/src/infrastructure/di/checkout-draft-followup';
import {readDraftResumeToken,draftReturnSummary} from '@/src/interface/checkout-draft-followup';
import {CheckoutDraftResume,CheckoutDraftUnavailable} from '@/components/checkout-draft-resume';
export const dynamic='force-dynamic';
export const revalidate=0;
export const metadata:Metadata={title:'Your saved checkout',robots:{index:false,follow:false},referrer:'no-referrer'};
export default async function DraftResumePage(){
  const token=readDraftResumeToken((await cookies()).toString());
  if(!token)return <CheckoutDraftUnavailable/>;
  const result=await readDraftReturn(token);
  return result.ok&&result.value?<CheckoutDraftResume saved={draftReturnSummary(result.value)}/>:<CheckoutDraftUnavailable/>;
}
