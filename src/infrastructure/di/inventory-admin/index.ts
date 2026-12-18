import 'server-only';
import { requireAdminAccess } from '@/src/infrastructure/di/admin-access';
import { makeInventoryManagement } from '../../../application/inventory';
import { inventoryRepository } from '../inventory';
export const inventoryManagement=makeInventoryManagement(inventoryRepository,async()=>(await requireAdminAccess()).authUserId);
