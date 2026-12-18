import {retryOrderConfirmationEmail} from '@/lib/application/email';
import {createSupabaseOrderEmailRetryRepository} from '@/lib/infrastructure/supabase';
import {orderEmailDelivery} from '../order-email-delivery';
import type {OrderConfirmationSender} from '@/lib/domain/email';
import {serviceDatabase} from '../database';
const sender:OrderConfirmationSender={async send(claim){await orderEmailDelivery.confirmation(claim.order,claim.emailEventId);}};
export const retryOrderEmail=(input:{orderId?:string;emailEventId?:string})=>retryOrderConfirmationEmail(input,{repository:createSupabaseOrderEmailRetryRepository({database:serviceDatabase}),sender});
