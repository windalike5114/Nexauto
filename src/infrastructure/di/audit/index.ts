import {makeAuditRepository} from '@/lib/infrastructure/supabase';
import {serviceDatabase} from '../database';
export const {write:writeSystemAuditEvent}=makeAuditRepository(serviceDatabase);
