import {z} from 'zod';
import {makeReadCustomerOrderDocuments} from '../../application/account-orders';
import type {CustomerOrderDocumentProvider,CustomerOrderDocumentRepository} from '../../domain/account-orders';
import {ownedResource,type AccountOwnerReader,type IdRoute} from '../owned-resource';
import {privateJson} from '../http';
import {customerOrderDocumentsSchema} from './schema';

export function makeCustomerOrderDocumentHandler(deps:{owner:AccountOwnerReader;repository:CustomerOrderDocumentRepository;provider:CustomerOrderDocumentProvider}){
  const read=makeReadCustomerOrderDocuments(deps.repository,deps.provider);
  return (request:Request,context:IdRoute)=>ownedResource(request,deps.owner,async owner=>{
    const {id}=z.object({id:z.string().uuid()}).parse(await context.params);
    const result=await read(id,owner);
    if(result.ok)return privateJson({ok:true,data:customerOrderDocumentsSchema.parse(result.value)});
    const missing=result.error.code==='ORDER_NOT_FOUND';
    return privateJson({ok:false,error:{code:result.error.code,message:missing?'This order was not found.':'Could not retrieve the document from Stripe. Please retry.'}},missing?404:503);
  });
}
