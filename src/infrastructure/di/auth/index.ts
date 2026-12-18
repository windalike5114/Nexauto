import {createSessionClient as createClient} from '@/src/infrastructure/di/session-server';
import { makeAuthenticate,makeReadAuthSession } from '../../../application/auth';
import { makeAuthRepository,makeAuthSessionRepository } from '../../auth';
import { getAuthCallbackUrl,makeAuthHandler,makeAuthSessionGet } from '../../../interface/auth';

export const authPOST = makeAuthHandler((command,origin,returnTo) =>
  makeAuthenticate(makeAuthRepository(createClient,getAuthCallbackUrl(origin,returnTo)))(command));
export const authSessionGET=makeAuthSessionGet(makeReadAuthSession(makeAuthSessionRepository(createClient)));
