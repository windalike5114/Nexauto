'use client';
import {useCallback,useState} from 'react';
import {type CheckoutResumeDetails} from '@/src/domain/checkout';
import {emptyCheckoutAddress} from '@/src/interface/checkout';
import {useCheckoutAddress} from './use-checkout-address';
import {useDeliveryResume} from './use-delivery-resume';

export function useDelivery(account:{userId:string;email:string;ready:boolean}){
  const [email,setEmail]=useState(account.email);
  const billing=useCheckoutAddress(),shipping=useCheckoutAddress();
  const [hasDifferentBillingAddress,setHasDifferentBillingAddress]=useState(false);
  const [deliveryNotes,setDeliveryNotes]=useState('');
  const restoreBilling=billing.restore,restoreShipping=shipping.restore;
  const reset=useCallback((initialEmail:string)=>{
    setEmail(initialEmail);restoreBilling(emptyCheckoutAddress);
    restoreShipping({...emptyCheckoutAddress,addressType:'residential',signatureRequired:false});
    setHasDifferentBillingAddress(false);setDeliveryNotes('');
  },[restoreBilling,restoreShipping]);
  const restore=useCallback((draft:CheckoutResumeDetails)=>{
    setEmail(draft.email);restoreBilling(draft.billingAddress);restoreShipping(draft.shippingAddress);
    setHasDifferentBillingAddress(draft.hasDifferentShippingAddress);setDeliveryNotes(draft.deliveryNotes);
  },[restoreBilling,restoreShipping]);
  const resumed=useDeliveryResume(account,reset,restore);
  function changeBillingAddress(different:boolean){
    if(different&&!billing.address.recipientName&&!billing.address.phone){
      billing.change('recipientName',shipping.address.recipientName);
      billing.change('phone',shipping.address.phone);
    }
    setHasDifferentBillingAddress(different);
  }
  const address={...shipping.address,deliveryNotes:deliveryNotes.trim()||undefined};
  const billingAddress=hasDifferentBillingAddress?billing.address:shipping.address;
  return {email,setEmail,billing,shipping,address,billingAddress,hasDifferentBillingAddress,changeBillingAddress,deliveryNotes,setDeliveryNotes,restore,...resumed};
}
export type DeliveryModel=ReturnType<typeof useDelivery>;
