import type {Resend} from 'resend';
import {z} from 'zod';
import type {EmailTransport} from '../../domain/mail';
const sentSchema=z.object({id:z.string().min(1)});
export function makeResendTransport(resend:Resend,replyTo:string):EmailTransport{
  return {async send(input){
    const result=await resend.emails.send({from:input.from,to:input.to,subject:input.subject,html:input.html,
      text:input.text,replyTo:input.replyTo??replyTo},input.idempotencyKey?{idempotencyKey:input.idempotencyKey}:undefined);
    if(result.error)throw new Error('Mail provider rejected delivery.');
    return sentSchema.parse(result.data);
  }};
}
