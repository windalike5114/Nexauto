import {z} from 'zod';
import {makeReadCustomerOrder} from '../../application/account-orders';
import type {CustomerOrderRepository} from '../../domain/account-orders';
import {ownedResource,type AccountOwnerReader,type IdRoute} from '../owned-resource';
import {privateJson} from '../http';
import {customerOrderSchema} from './schema';

export function makeCustomerOrderHandler(deps:{owner:AccountOwnerReader;repository:CustomerOrderRepository}){
  const read=makeReadCustomerOrder(deps.repository);
  return (request:Request,context:IdRoute)=>ownedResource(request,deps.owner,async owner=>{
    const {id}=z.object({id:z.string().uuid()}).parse(await context.params);
    const result=await read(id,owner);
    if(result.ok)return privateJson({ok:true,data:customerOrderSchema.parse(result.value)});
    const missing=result.error.code==='ORDER_NOT_FOUND';
    return privateJson({ok:false,error:{code:result.error.code,message:missing?'This order was not found.':'Could not load this order. Please retry.'}},missing?404:503);
  });
}
