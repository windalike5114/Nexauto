import {CustomerAddressError} from './address-errors';
import {CustomerVehicleError,type CustomerVehicleErrorCode} from './vehicle-errors';
import {OrderClaimError,type OrderClaimErrorCode} from './order-claim-errors';
export type AccountFailure = {code:CustomerAddressError['code']|CustomerVehicleErrorCode|OrderClaimErrorCode|'ACCOUNT_UNAVAILABLE'|'ACCOUNT_UNAUTHENTICATED'|'ACCOUNT_EMAIL_UNVERIFIED'|'ACCOUNT_CHANGED'};
export function accountFailure(error:unknown):AccountFailure {
  return error instanceof CustomerAddressError||error instanceof CustomerVehicleError||error instanceof OrderClaimError?{code:error.code}:{code:'ACCOUNT_UNAVAILABLE'};
}
