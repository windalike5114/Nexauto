import type {AccountReadRepository,CustomerOrderClaimRepository,AccountSnapshot} from '../../domain/account';
import {readAccountSnapshot} from '../../application/account';
import {accountResult,ownedResource,type AccountOwnerReader} from '../owned-resource';
import {accountResponseSchema} from './schemas';
import {presentAccountOrder} from './orders';

function accountPayload(snapshot:AccountSnapshot){
  const {owner,orders,vehicles,welcomeReward,claim}=snapshot;
  const payload=accountResponseSchema.parse({user:owner.user,profile:owner.profile,vehicles,orders:orders.map(presentAccountOrder),rewards:{welcome:welcomeReward}});
  const claimResult=claim.ok?claim.value:{claimedCount:0,alreadyOwnedCount:0,conflictCount:0,skippedCount:0,claimedOrderIds:[],warning:'Order history could not be linked right now.'};
  return {...payload,claimResult,legacyFallbackUsed:orders.some(order=>order.ownershipSource==='legacy_email')};
}
export function makeAccountReadHandler(deps:{owner:AccountOwnerReader;repository:AccountReadRepository;claims:CustomerOrderClaimRepository}){
  return (request:Request)=>ownedResource(request,deps.owner,async owner=>accountResult(await readAccountSnapshot(owner,deps.repository,deps.claims),accountPayload));
}
