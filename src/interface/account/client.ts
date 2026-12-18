import type { Result } from '../../domain/result';
import { accountResponseSchema } from './schemas';
import type { AccountResponse } from './types';
import {withRequestDeadline} from '../http';

export async function requestAccount(transport: typeof fetch = fetch): Promise<Result<AccountResponse | null,{ message: string }>> {
  try {
    return await withRequestDeadline(async signal => {
    const response = await transport('/api/account',{ credentials: 'same-origin',cache: 'no-store',signal });
    if (response.status === 401) return { ok: true,value: null };
    const parsed = accountResponseSchema.safeParse(await response.json());
    if (response.ok && parsed.success) return { ok: true,value: parsed.data };
    return { ok: false,error: { message: 'Could not load your account. Please retry.' } };
    },8000);
  } catch { /* Only public, validated account fields may enter the view. */ }
  return { ok: false,error: { message: 'Could not load your account. Please retry.' } };
}

