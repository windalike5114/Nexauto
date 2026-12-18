import {z} from 'zod';
import type {SupabaseClient} from '@supabase/supabase-js';
import {OrderClaimError,normalizeClaimEmail,type CustomerOrderClaimRepository} from '../../domain/account';
const row=z.object({claimed_count:z.coerce.number().int().nonnegative(),already_owned_count:z.coerce.number().int().nonnegative(),conflict_count:z.coerce.number().int().nonnegative(),skipped_count:z.coerce.number().int().nonnegative(),claimed_order_ids:z.array(z.string().uuid()).nullable()});
export function makeAccountOrderClaimRepository(database:()=>SupabaseClient):CustomerOrderClaimRepository{
  return {async claimVerifiedEmailOrders(context){
    const {data,error}=await database().rpc('claim_customer_orders_for_verified_user',{p_auth_user_id:context.authUserId,p_verified_email:normalizeClaimEmail(context.verifiedEmail)});
    if(error)throw repositoryError(error);
    const value=row.parse(Array.isArray(data)?data[0]:data);
    return {claimedCount:value.claimed_count,alreadyOwnedCount:value.already_owned_count,conflictCount:value.conflict_count,skippedCount:value.skipped_count,claimedOrderIds:value.claimed_order_ids??[]};
  }};
}
function repositoryError(error: { message?: string }) {
  const message = error.message ?? "";

  if (message.includes("customer_profile_email_mismatch")) {
    return new OrderClaimError("ORDER_CLAIM_EMAIL_MISMATCH", "Verified email does not match the customer profile.");
  }

  if (message.includes("customer_profile_not_found")) {
    return new OrderClaimError("ORDER_CLAIM_PROFILE_MISSING", "Customer profile was not found.");
  }

  if (message.includes("duplicate_customer_profile")) {
    return new OrderClaimError("ORDER_CLAIM_DUPLICATE_PROFILE", "Duplicate customer profiles were found.");
  }

  if (message.includes("verified_email_required") || message.includes("auth_user_required")) {
    return new OrderClaimError("ORDER_CLAIM_EMAIL_NOT_VERIFIED", "Verified account email is required.");
  }

  return new OrderClaimError("ORDER_CLAIM_REPOSITORY_FAILED", "Order claim request failed.");
}
