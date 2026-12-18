import type {AccountUser} from './owner';

export type WelcomeReward = {userId:string|null;email:string|null;status:'guest'|'available'|'used'|'unavailable'};
export interface WelcomeRewardRepository {
  user():Promise<AccountUser|null>;
  used(email:string):Promise<boolean>;
}
