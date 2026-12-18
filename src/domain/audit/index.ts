export type AuditEvent={eventType:string;entityType:string;entityId?:string|null;actorType:'system'|'admin'|'cron';actorId?:string|null;
  summary:string;metadata?:Record<string,unknown>};
export interface AuditRepository {write(event:AuditEvent):Promise<void>}
