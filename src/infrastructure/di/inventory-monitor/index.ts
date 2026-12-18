import 'server-only';
import { z } from 'zod';
import { serviceDatabase } from '../database';
import { sendEmail } from '../mail';
import { emailSenders } from '../mail-config';
import { opsAuthorization } from '../../ops';
import { makeInventoryHealthRepository, makeInventoryMonitorRepository } from '../../inventory';
import { makeInventoryMonitor } from '../../../application/inventory';
import { makeInventoryMonitorHandler, inventoryMonitorMessage } from '../../../interface/inventory';

const run = makeInventoryMonitor({
  ...makeInventoryMonitorRepository(serviceDatabase), ...makeInventoryHealthRepository(serviceDatabase), now: Date.now,
  async send(key, report) {
    const to = z.array(z.email()).min(1).max(5).parse(JSON.parse(process.env.OPS_ALERT_RECIPIENTS ?? 'null'));
    const result = await sendEmail({ ...inventoryMonitorMessage(report), type: 'operational_alert', to,
      from: emailSenders.noreply, idempotencyKey: `inventory:${key}` });
    if (!result?.id) throw new Error('Inventory notification unavailable');
    return result.id;
  },
});
export const inventoryMonitorGET = makeInventoryMonitorHandler({
  authorize: header => opsAuthorization(header, [process.env.OPS_MONITOR_SECRET]), run,
});
