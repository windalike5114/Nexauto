import {createSessionClient} from '../session-server';
import {makeAdminSessionRepository} from '../../admin-session';
import {makeCheckAdminAccess} from '@/lib/application/admin';
import {AdminConfigurationError,AdminForbiddenError,AdminInfrastructureError,AdminUnauthenticatedError} from '@/lib/domain/admin';

export const checkAdminAccess=makeCheckAdminAccess(makeAdminSessionRepository(createSessionClient,()=>process.env.ADMIN_EMAILS));
export async function requireAdminAccess(){
  const access=await checkAdminAccess();
  if(access.ok)return access.value;
  switch(access.error.reason){
    case 'not_configured':throw new AdminConfigurationError();
    case 'signed_out':throw new AdminUnauthenticatedError();
    case 'forbidden':throw new AdminForbiddenError();
    default:throw new AdminInfrastructureError();
  }
}
