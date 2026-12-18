import {Resend} from 'resend';
import {makeSendEmail,makeRecordEmailDelivery} from '../../../application/mail';
import type {SendEmailInput} from '../../../domain/mail';
import {makeEmailEventRepository,makeResendTransport} from '../../mail';
import {serviceDatabase} from '../database';
import {resultValue} from '../../../interface/result';
import {emailAddresses} from '@/src/infrastructure/di/mail-config';
const provider=process.env.RESEND_API_KEY?new Resend(process.env.RESEND_API_KEY):null;
const events=makeEmailEventRepository(serviceDatabase);
const send=makeSendEmail({events,transport:provider?makeResendTransport(provider,emailAddresses.support):null,
  now:()=>new Date().toISOString()});
export const recordEmailDelivery=makeRecordEmailDelivery(events);
export async function sendEmail(input:SendEmailInput){return resultValue(await send(input));}
