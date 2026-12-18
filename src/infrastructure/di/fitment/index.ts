import 'server-only';
import { createSupabaseAdminClient } from '@/src/infrastructure/di/database';
import { makeFitmentAccess } from '../../../application/fitment';
import { makeFitmentRepository } from '../../fitment';
import { resultValue } from '../../../interface/result';
export const fitmentRepository = makeFitmentRepository(() => {
  const client = createSupabaseAdminClient();
  if (!client) throw new Error('Fitment lookup unavailable');
  return client;
});
const readFitment = makeFitmentAccess(fitmentRepository);
export async function fitmentAccess(...args:Parameters<typeof readFitment>){return resultValue(await readFitment(...args));}
