import {z} from 'zod';
import type {AccountFailure,WelcomeReward} from '../../domain/account';
import type {Result} from '../../domain/result';
import {isSameOrigin,privateJson,withRequestDeadline} from '../http';

const rewardSchema=z.object({userId:z.uuid().nullable(),email:z.email().nullable(),status:z.enum(['guest','available','used','unavailable'])});
export function makeWelcomeRewardGet(read:()=>Promise<Result<WelcomeReward,AccountFailure>>) {
  return async(request:Request)=>{
    if(!isSameOrigin(request))return privateJson({error:'Cross-site requests are not allowed.'},403);
    const result=await read();
    return result.ok?privateJson({reward:rewardSchema.parse(result.value)}):privateJson({error:'Could not check welcome reward.'},503);
  };
}
export async function requestWelcomeReward(transport:typeof fetch=fetch):Promise<Result<WelcomeReward,{message:string}>> {
  try {
    return await withRequestDeadline(async signal=>{
      const response=await transport('/api/account/reward',{credentials:'same-origin',cache:'no-store',signal});
      const payload=z.object({reward:rewardSchema}).safeParse(await response.json());
      if(!response.ok||!payload.success)throw new Error('Invalid reward response');
      return {ok:true,value:payload.data.reward};
    },8000);
  }catch{return {ok:false,error:{message:'Could not check welcome reward.'}};}
}
