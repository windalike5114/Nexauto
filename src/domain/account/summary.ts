import type {OrderOwnershipSource,OrderClaimResult} from './order-claim';
import type {CustomerVehicle} from './vehicle';
import type {AccountOwner} from './owner';
import type {AccountFailure} from './errors';
import type {Result} from '../result';
export type AccountOrderData={id:string;orderNumber:string|null;createdAt:string;paymentStatus:string;fulfillmentStatus:string|null;
  vehicle:{make:string;model:string;year:number}|null;items:{name:string;sku:string;quantity:number}[];total:number;ownershipSource:OrderOwnershipSource};
export interface AccountReadRepository{
  welcomeUsed(email:string):Promise<boolean>;
  vehicles(profileId:string):Promise<CustomerVehicle[]>;
  orders(profileId:string,email:string):Promise<AccountOrderData[]>;
}
export type AccountSnapshot={owner:AccountOwner;vehicles:CustomerVehicle[];orders:AccountOrderData[];
  claim:Result<OrderClaimResult,AccountFailure>;welcomeReward:{percentOff:number;status:'used'|'available'|'unavailable'}};
