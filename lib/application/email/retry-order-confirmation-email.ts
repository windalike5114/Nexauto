import {EmailRetryError,type OrderEmailRetryRepository,type OrderConfirmationSender,type EmailRetryOutcome} from '@/lib/domain/email';
import {retryPolicy} from '@/lib/domain/recovery';
import type {Result} from '@/src/domain/result';
type RetryResult=Result<EmailRetryOutcome,EmailRetryError>;
export async function retryOrderConfirmationEmail(input:{orderId?:string;emailEventId?:string},deps:{repository:OrderEmailRetryRepository;sender:OrderConfirmationSender}):Promise<RetryResult>{
 try{
  const claim=await deps.repository.claimRetryableOrderConfirmation(input);
  if(!claim)return {ok:false,error:new EmailRetryError('EMAIL_RETRY_NOT_ELIGIBLE','No retryable order confirmation email was found.')};
  if(claim.attemptCount>=retryPolicy.maxApplicationAttempts){
   await deps.repository.markRetryFailed({emailEventId:claim.emailEventId,errorSummary:'Email retry limit reached.',retryable:false});
   return {ok:false,error:new EmailRetryError('EMAIL_RETRY_LIMIT_REACHED','Email retry limit reached.')};
  }
  try{
   await deps.sender.send(claim);
   await deps.repository.markRetrySent({emailEventId:claim.emailEventId});
   return {ok:true,value:{status:'sent',emailEventId:claim.emailEventId}};
  }catch{
   await deps.repository.markRetryFailed({emailEventId:claim.emailEventId,errorSummary:'Order confirmation delivery failed.',retryable:true});
   return unavailable();
  }
 }catch{return unavailable();}
}
function unavailable():RetryResult{return {ok:false,error:new EmailRetryError('EMAIL_RETRY_INFRASTRUCTURE','Order confirmation email retry failed.')};}
