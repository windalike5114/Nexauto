import Stripe from 'stripe';
import {makeCustomerOrderRepository,makeCustomerOrderDocumentRepository} from '../../account-orders';
import {makeStripeOrderDocumentProvider} from '../../order-documents';
import {makeCustomerOrderHandler,makeCustomerOrderDocumentHandler} from '../../../interface/account-orders';
import {serviceDatabase} from '../database';
import {readAccountOwner} from '../account-owner';

export const customerOrderGET=makeCustomerOrderHandler({owner:readAccountOwner,repository:makeCustomerOrderRepository(serviceDatabase)});
function payments(){
  const key=process.env.STRIPE_SECRET_KEY;
  if(!key)throw new Error('Payment documents are not configured.');
  return new Stripe(key,{timeout:10000,maxNetworkRetries:1});
}
export const customerOrderDocumentGET=makeCustomerOrderDocumentHandler({owner:readAccountOwner,
  repository:makeCustomerOrderDocumentRepository(serviceDatabase),provider:makeStripeOrderDocumentProvider(payments)});
