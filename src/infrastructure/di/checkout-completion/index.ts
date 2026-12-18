import Stripe from 'stripe';
import {createSessionClient as createClient} from '@/src/infrastructure/di/session-server';
import {serviceDatabase} from '../database';
import {makeCheckoutCompletionRepository} from '../../checkout';
import {makeReadCheckoutCompletion} from '@/lib/application/checkout';
function payments(){
  const secret=process.env.STRIPE_SECRET_KEY;
  if(!secret)throw new Error('Payment verification unavailable.');
  return new Stripe(secret);
}
export const readCheckoutCompletion=makeReadCheckoutCompletion(makeCheckoutCompletionRepository(serviceDatabase,payments,createClient));
