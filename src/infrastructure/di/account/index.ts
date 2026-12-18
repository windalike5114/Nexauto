import {makeAccountOrderClaimRepository,makeAccountReadRepository,makeAccountOwnerRepository,makeAccountProfileRepository,makeWelcomeCouponReader} from '../../account';
import {serviceDatabase} from '../database';
import {makeAccountReadHandler,makeWelcomeRewardGet} from '../../../interface/account';
import {readWelcomeReward} from '../../../application/account';
import {createSessionClient} from '../session-server';
import {readAccountOwner} from '../account-owner';

export const accountGET=makeAccountReadHandler({owner:readAccountOwner,claims:makeAccountOrderClaimRepository(serviceDatabase),
  repository:makeAccountReadRepository(serviceDatabase)});
const rewardIdentity=makeAccountOwnerRepository(createSessionClient,makeAccountProfileRepository(serviceDatabase).upsert);
export const welcomeRewardGET=makeWelcomeRewardGet(()=>readWelcomeReward({user:rewardIdentity.user,used:makeWelcomeCouponReader(serviceDatabase)}));
