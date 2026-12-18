import { addressFormPayload,saveAccountAddress,deleteAccountAddress,defaultAccountAddress,mergeAccountAddress,type AccountAddress } from '@/src/interface/addresses';
import type { useAddressData } from './use-address-data';
type View = Pick<ReturnType<typeof useAddressData>,'setAddresses'|'setMessage'|'userId'>;

export async function performAddressSave(data:View,editing:AccountAddress|null,form:HTMLFormElement) {
  const result=await saveAccountAddress(editing?.id??null,addressFormPayload(form),{userId:data.userId});
  if(!result.ok){data.setMessage(result.error.message);return false;}
  data.setAddresses(values=>mergeAccountAddress(values,result.value.address));
  data.setMessage(editing?'Address updated.':'Address saved.');return true;
}
export async function performAddressDelete(data:View,id:string) {
  const result=await deleteAccountAddress(id,{userId:data.userId});
  if(!result.ok){data.setMessage(result.error.message);return;}
  data.setAddresses(values=>values.filter(address=>address.id!==id).map(address=>({...address,
    isDefaultShipping:result.value.replacementDefaultAddressId?address.id===result.value.replacementDefaultAddressId:address.isDefaultShipping})));
  data.setMessage('Address deleted.');
}
export async function performAddressDefault(data:View,id:string) {
  const result=await defaultAccountAddress(id,{userId:data.userId});
  if(!result.ok){data.setMessage(result.error.message);return;}
  data.setAddresses(values=>values.map(address=>({...address,isDefaultShipping:address.id===result.value.address.id})));
  data.setMessage('Default shipping address updated.');
}
