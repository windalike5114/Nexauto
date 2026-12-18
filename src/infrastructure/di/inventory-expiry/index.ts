import 'server-only';
import { opsAuthorization } from '../../ops';
import { makeInventoryExpiryHandler } from '../../../interface/inventory';
import { inventoryRepository } from '../inventory';
export const inventoryExpiryGET=makeInventoryExpiryHandler({authorize:header=>opsAuthorization(header,[process.env.CRON_SECRET]),expire:limit=>inventoryRepository.expire(limit)});
