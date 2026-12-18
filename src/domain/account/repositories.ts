import type {CustomerAddressInput,CustomerAddressPatch,CustomerVehicleInput,CustomerVehiclePatch} from './inputs';
import type {CustomerAddress,CustomerAddressImportResult,CustomerAddressMutationContext} from './address';
import type {CustomerVehicle,CustomerVehicleMutationContext,DeleteCustomerVehicleResult} from './vehicle';
import type {OrderClaimContext,OrderClaimResult} from './order-claim';
export interface CustomerAddressRepository {
  list(context:CustomerAddressMutationContext):Promise<CustomerAddress[]>;
  create(context:CustomerAddressMutationContext,input:CustomerAddressInput):Promise<CustomerAddress>;
  update(context:CustomerAddressMutationContext,id:string,input:CustomerAddressPatch):Promise<CustomerAddress>;
  delete(context:CustomerAddressMutationContext,id:string):Promise<{deletedAddressId:string;replacementDefaultAddressId:string|null}>;
  setDefault(context:CustomerAddressMutationContext,id:string):Promise<CustomerAddress>;
  importLegacy(context:CustomerAddressMutationContext,inputs:CustomerAddressInput[]):Promise<CustomerAddressImportResult>;
}
export interface CustomerVehicleRepository {
  save(context:CustomerVehicleMutationContext,input:CustomerVehicleInput):Promise<CustomerVehicle>;
  update(context:CustomerVehicleMutationContext,id:string,input:CustomerVehiclePatch):Promise<CustomerVehicle>;
  delete(context:CustomerVehicleMutationContext,id:string):Promise<DeleteCustomerVehicleResult>;
  setDefault(context:CustomerVehicleMutationContext,id:string):Promise<CustomerVehicle>;
}
export interface CustomerOrderClaimRepository {claimVerifiedEmailOrders(context:OrderClaimContext):Promise<OrderClaimResult>}
