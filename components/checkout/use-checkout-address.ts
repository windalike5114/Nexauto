'use client';
import {useCallback,useState} from 'react';
import {emptyCheckoutAddress} from '@/src/interface/checkout';
import type {CheckoutShippingAddress} from '@/lib/domain/checkout';
import type {AddressCandidate} from '@/src/domain/address-search';
import {useAddressSearch} from './use-address-search';
import {useAddressDetails} from './use-address-details';

export type DeliveryField='recipientName'|'phone'|'line1'|'line2'|'suburb'|'city'|'region'|'postcode';

export function useCheckoutAddress(){
  const [address,setAddress]=useState<CheckoutShippingAddress>(emptyCheckoutAddress);
  const [query,setQuery]=useState('');
  const details=useAddressDetails();
  const cancel=details.cancel;
  const search=useAddressSearch(query,address.formatted??'');
  const restore=useCallback((next:CheckoutShippingAddress)=>{cancel();setAddress({...next});setQuery('');},[cancel]);
  function change(key:DeliveryField,value:string){
    details.cancel();
    if(key==='recipientName'||key==='phone'){setAddress(current=>({...current,[key]:value}));return;}
    setQuery(key==='line1'?value:'');
    setAddress(current=>({...current,[key]:value,source:'manual',formatted:undefined,placeId:undefined,addy:undefined}));
  }
  async function select(candidate:AddressCandidate){
    const row=await details.resolve(candidate.placeId);
    if(!row)return;
    setAddress(current=>({...current,line1:row.line1,line2:row.line2,suburb:row.suburb,city:row.city,
      region:row.region,postcode:row.postcode,country:'NZ',source:'addy',formatted:row.formatted,placeId:row.placeId,addy:row.addy}));
    setQuery('');
  }
  function changePreferences(preferences:Pick<CheckoutShippingAddress,'addressType'|'signatureRequired'>){
    setAddress(current=>({...current,...preferences}));
  }
  return {address,change,search,details,select,restore,changePreferences};
}
export type CheckoutAddressModel=ReturnType<typeof useCheckoutAddress>;
