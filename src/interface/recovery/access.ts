import {privateJson} from '../http';
export function makeRecoveryAccess(secret:()=>string|undefined){
  return (request:Request)=>{
    const expected=secret();
    if(!expected)return privateJson({error:'Recovery endpoint is not configured.'},503);
    const authorization=request.headers.get('authorization');
    const bearer=authorization?.startsWith('Bearer ')?authorization.slice('Bearer '.length):null;
    return bearer===expected||request.headers.get('x-internal-recovery-secret')===expected?null:privateJson({error:'Not authorized.'},401);
  };
}
