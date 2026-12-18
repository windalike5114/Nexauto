import type {FitmentProduct,WiperEvidence} from './types';
import {wiperDecision} from './wipers';

export function compatibleRearLength(ids:string[],front:FitmentProduct,evidence:WiperEvidence[]):number|null{
  if(!ids.length||ids.length>500||front.rearLength!==undefined||wiperDecision(ids,front,evidence).status!=='fits')return null;
  const members=new Set(ids),lengths=new Set(evidence.filter(row=>members.has(row.applicationId)).map(row=>row.rearLengthIn));
  if(lengths.size!==1)return null;
  const [length]=lengths;
  return typeof length==='number'&&Number.isFinite(length)&&length>0?length:null;
}
