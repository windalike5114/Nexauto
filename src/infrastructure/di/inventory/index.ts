import 'server-only';
import { createSupabaseAdminClient } from '@/src/infrastructure/di/database';
import { makeInventoryRepository,makeInventoryPaymentRepository,makeInventoryAdminReader } from '../../inventory';
import { makeInventoryRefundHandler } from '../../../interface/inventory';
function database(){const client=createSupabaseAdminClient();if(!client)throw new Error('Inventory unavailable');return client;}
export const inventoryRepository=makeInventoryRepository(database);
export const inventoryPayments=makeInventoryPaymentRepository(database);
export const inventoryWebhook={refundEvent:makeInventoryRefundHandler(inventoryRepository)};
export const readInventoryAdmin=makeInventoryAdminReader(database);
