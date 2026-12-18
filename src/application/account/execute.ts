import {accountFailure,type AccountFailure} from '../../domain/account';
import type {Result} from '../../domain/result';
export async function executeAccount<T>(operation:()=>Promise<T>):Promise<Result<T,AccountFailure>> {
  try{return {ok:true,value:await operation()};}catch(error){return {ok:false,error:accountFailure(error)};}
}
