import type {AccountOwner} from '../../domain/account';
import type {CustomerOrderDetail,CustomerOrderFailure,CustomerOrderRepository} from '../../domain/account-orders';
import type {Result} from '../../domain/result';
export {makeReadCustomerOrderDocuments} from './read-documents';

export function makeReadCustomerOrder(repository:CustomerOrderRepository){
  return async(id:string,owner:AccountOwner):Promise<Result<CustomerOrderDetail,CustomerOrderFailure>>=>{
    try{
      const order=await repository.find(id,owner);
      return order?{ok:true,value:order}:{ok:false,error:{code:'ORDER_NOT_FOUND'}};
    }catch{return {ok:false,error:{code:'ORDER_UNAVAILABLE'}};}
  };
}
