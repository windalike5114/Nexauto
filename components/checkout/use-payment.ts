'use client';
import {useEffect,useRef,useState} from 'react';
import {requestCheckout,validateCheckoutDetails} from '@/src/interface/checkout';
import type {CartModel} from '../cart';
import type {DeliveryModel} from './use-delivery';
import {currentCartItem} from '@/lib/domain/pricing';
import {trackSiteEvent} from '@/src/interface/site-analytics';
export function usePayment(cart:CartModel,delivery:DeliveryModel){
  const [pending,setPending]=useState(false),[error,setError]=useState(''),revision=useRef(0);
  const signature=JSON.stringify([cart.lines.items,cart.reward.userId,cart.coupon.code,cart.reward.status,delivery.email,delivery.address,delivery.billingAddress]);
  useEffect(()=>{const tracker=revision;tracker.current++;return()=>{tracker.current++;};},[signature]);
  const availability=cart.lines.availability;
  const disabled=pending||!delivery.ready||delivery.blocked||!cart.lines.ready||!cart.lines.items.length||availability.commercialRefreshing||Boolean(availability.commercialError)||cart.coupon.pending;
  async function submit(event:React.FormEvent<HTMLFormElement>,progressRevision?:number){
    event.preventDefault();if(disabled)return;setError('');
    if(cart.coupon.draft.trim()&&!cart.coupon.code){
      const applied=await cart.coupon.apply();
      setError(applied?'Coupon applied. Review your total, then continue.':'Check the coupon code or remove it to continue.');return;
    }
    const details=validateCheckoutDetails(delivery.email,delivery.address,delivery.billingAddress);
    if(!details.success){trackSiteEvent('address_invalid');setError('Please complete your email, billing address and shipping address.');return;}
    const current=revision.current;setPending(true);
    const result=await requestCheckout({items:cart.lines.items.map(currentCartItem),customer:{email:details.data.email},shippingAddress:details.data.address,
      billingAddress:details.data.billingAddress,hasDifferentShippingAddress:delivery.hasDifferentBillingAddress,
      couponCode:cart.coupon.code||undefined,welcomeRewardApplied:!cart.reward.blocked&&cart.reward.status==='applied'},cart.checkoutRequest,undefined,progressRevision);
    if(current!==revision.current){setPending(false);setError('Your details changed. Please review and try again.');return;}
    setPending(false);
    if(result.ok)window.location.assign(result.value);else setError(result.error.message);
  }
  return {pending,error,disabled,submit};
}
