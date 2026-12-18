import type {SupabaseClient} from '@supabase/supabase-js';
import type {AuditEvent,AuditRepository} from '@/src/domain/audit';
export function makeAuditRepository(database:()=>SupabaseClient):AuditRepository {
  return {write:input=>writeEvent(database,input)};
}
async function writeEvent(database:()=>SupabaseClient,input:AuditEvent){
  const {error}=await database().from("system_audit_events").insert({
    event_type: input.eventType,
    entity_type: input.entityType,
    entity_id: input.entityId ?? null,
    actor_type: input.actorType,
    actor_id: input.actorId ?? null,
    summary: input.summary,
    metadata: sanitizeMetadata(input.metadata ?? {})
  });
  if(error)throw error;
}

function sanitizeMetadata(metadata: Record<string, unknown>) {
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (/secret|token|key|payload|address/i.test(key)) continue;
    sanitized[key] = value;
  }
  return sanitized;
}
