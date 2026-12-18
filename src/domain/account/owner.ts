export type AccountUser = {id:string;email:string|null;emailVerified:boolean;name:string|null;registeredAt?:string};
export type AccountProfile = {id:string;authUserId:string|null;email:string;name:string|null};
export type AccountOwner = {user:AccountUser&{email:string};profile:AccountProfile;context:{authUserId:string;customerProfileId:string}};
export interface AccountOwnerRepository {
  user():Promise<AccountUser|null>;
  profile(user:AccountUser):Promise<AccountProfile>;
}
export interface AccountProfileRepository {
  upsert(user:AccountUser):Promise<AccountProfile>;
}
export type PurchasedVehicle={applicationId:string;make:string;model:string;year:number};
export interface GuestAccountRepository {
  profile(email:string,name:string|null):Promise<AccountProfile>;
  vehicle(profile:AccountProfile,vehicle:PurchasedVehicle):Promise<void>;
  hasOrders(email:string):Promise<boolean>;
}
