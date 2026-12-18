import type {AccountOwner} from '../../domain/account';
import {emptyOrderDocuments,type CustomerOrderDocuments,type CustomerOrderDocumentFailure,type CustomerOrderDocumentProvider,type CustomerOrderDocumentRepository} from '../../domain/account-orders';
import type {Result} from '../../domain/result';

export function makeReadCustomerOrderDocuments(repository:CustomerOrderDocumentRepository,provider:CustomerOrderDocumentProvider){
  return async(id:string,owner:AccountOwner):Promise<Result<CustomerOrderDocuments,CustomerOrderDocumentFailure>>=>{
    try{
      const payment=await repository.findPayment(id,owner);
      if(!payment)return {ok:false,error:{code:'ORDER_NOT_FOUND'}};
      if(!['paid','refunded'].includes(payment.paymentStatus))return {ok:true,value:emptyOrderDocuments()};
      return {ok:true,value:await provider.read(payment)};
    }catch{return {ok:false,error:{code:'ORDER_DOCUMENTS_UNAVAILABLE'}};}
  };
}
