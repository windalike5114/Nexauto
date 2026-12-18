import type { AccountAddress } from './schemas';
export function mergeAccountAddress(addresses:AccountAddress[],next:AccountAddress) {
  const values=addresses.some(address=>address.id===next.id)?addresses.map(address=>address.id===next.id?next:address):[...addresses,next];
  return next.isDefaultShipping?values.map(address=>({...address,isDefaultShipping:address.id===next.id})):values;
}
export function formatAccountAddress(address:AccountAddress) {
  return [address.line1,address.line2,address.suburb,address.city,address.region,address.postcode,address.country].filter(Boolean).join(', ');
}
export function addressFormPayload(form:HTMLFormElement) {
  const values=new FormData(form);
  const fields=['label','recipientName','company','phone','line1','line2','suburb','city','region','postcode'];
  return {...Object.fromEntries(fields.map(key=>{const value=values.get(key);return [key,typeof value==='string'?value:''];})),
    country:'NZ',isDefaultShipping:values.get('isDefaultShipping')==='on'};
}
