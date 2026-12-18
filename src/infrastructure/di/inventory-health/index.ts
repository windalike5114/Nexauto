import 'server-only';
import { serviceDatabase } from '../database';
import { opsAuthorization } from '../../ops';
import { makeInventoryHealthRepository } from '../../inventory';
import { makeInventoryHealthReader } from '../../../application/inventory';
import { makeInventoryHealthHandler } from '../../../interface/inventory';

const run = makeInventoryHealthReader(makeInventoryHealthRepository(serviceDatabase));
export const inventoryHealthGET = makeInventoryHealthHandler({
  authorize: header => opsAuthorization(header, [process.env.CRON_SECRET]), run,
});
