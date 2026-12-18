import type {AdminDashboardRepository,AdminDashboardError} from '../../domain/admin-dashboard';
import type {AdminAccessResult} from '@/lib/domain/admin';
import type {Result} from '../../domain/result';
type Authorize=()=>Promise<AdminAccessResult>;
export function makeReadAdminDashboard(repository:AdminDashboardRepository,authorize:Authorize){
  return {
    overview:()=>read(authorize,async()=>{
      const [orders,variants,emailEvents,enquiries]=await Promise.all([
        repository.orders(),repository.variants(),repository.emails(),repository.enquiries()]);
      return {orders,variants,emailEvents,enquiries};
    }),
    orders:()=>read(authorize,repository.orders),catalogue:()=>read(authorize,repository.catalogue),
    content:()=>read(authorize,repository.content),emails:()=>read(authorize,repository.emails),
    customers:()=>read(authorize,repository.customers),enquiries:()=>read(authorize,repository.enquiries),
  };
}
async function read<T>(authorize:Authorize,load:()=>Promise<T>):Promise<Result<T,AdminDashboardError>>{
  try{
    const actor=await authorize();if(!actor.ok)return {ok:false,error:{code:'ADMIN_READ_FORBIDDEN'}};
    return {ok:true,value:await load()};
  }catch{return {ok:false,error:{code:'ADMIN_READ_UNAVAILABLE'}};}
}
