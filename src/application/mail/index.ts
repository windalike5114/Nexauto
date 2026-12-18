import type {EmailEventRepository,EmailTransport,SendEmailInput,MailError,EmailEventPatch} from '../../domain/mail';
import type {Result} from '../../domain/result';
type Dependencies={events:EmailEventRepository;transport:EmailTransport|null;now:()=>string};

export function makeSendEmail(deps:Dependencies){
  return (input:SendEmailInput)=>send(deps,input);
}

async function send(deps:Dependencies,input:SendEmailInput):Promise<Result<{id:string},MailError>>{
  const eventId=input.emailEventId??await createEvent(deps.events,input);
  if(!deps.transport){
    await recordEvent(deps.events,eventId,{status:'failed',errorCode:'Mail provider unavailable'});
    return {ok:false,error:{code:'MAIL_UNAVAILABLE'}};
  }
  try{
    const result=await deps.transport.send(input);
    await recordEvent(deps.events,eventId,{status:'sent',resendEmailId:result.id,sentAt:deps.now()});
    return {ok:true,value:result};
  }catch{
    await recordEvent(deps.events,eventId,{status:'failed',errorCode:'Mail delivery failed'});
    return {ok:false,error:{code:'MAIL_DELIVERY_FAILED'}};
  }
}

async function createEvent(events:EmailEventRepository,input:SendEmailInput){
  const recipients=Array.isArray(input.to)?input.to:[input.to];
  try{return await events.create({type:input.type,recipient:recipients.join(','),subject:input.subject,
    orderId:input.orderId,customerId:input.customerId,status:'queued'});}catch{return null;}
}

async function recordEvent(events:EmailEventRepository,id:string|null,patch:EmailEventPatch){
  if(!id)return;
  try{await events.update(id,patch);}catch{/* Delivery remains authoritative when optional logging is unavailable. */}
}

export function makeRecordEmailDelivery(events:EmailEventRepository){
  return async(id:string,patch:EmailEventPatch):Promise<Result<void,MailError>>=>{
    try{await events.updateByProviderId(id,patch);return {ok:true,value:undefined};}
    catch{return {ok:false,error:{code:'MAIL_EVENT_FAILED'}};}
  };
}
