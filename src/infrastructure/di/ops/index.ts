import { z } from 'zod';
import { createSupabaseAdminClient } from '@/src/infrastructure/di/database';
import { sendEmail } from '@/src/infrastructure/di/mail';
import { emailSenders } from '@/src/infrastructure/di/mail-config';
import { makeOpsMonitor } from '../../../application/ops';
import { makeOpsGet } from '../../../interface/ops';
import { opsAuthorization, opsMessage, opsProbe, opsRepository } from '../../ops';
import { resultValue } from '../../../interface/result';
const run = makeOpsMonitor({
  ...opsRepository(monitorDatabase), now: Date.now, probe: opsProbe,
  async send(key, report) {
    const to = z.array(z.email()).min(1).max(5).parse(JSON.parse(process.env.OPS_ALERT_RECIPIENTS ?? 'null'));
    const result = await sendEmail({ ...opsMessage(report), type: 'operational_alert', to, from: emailSenders.noreply, idempotencyKey: key });
    if (!result?.id) throw new Error('Monitor delivery unavailable');
    return result.id;
  },
});
function monitorDatabase() {
  const client = createSupabaseAdminClient();
  if (!client) throw new Error('Monitor storage unavailable');
  return client;
}
export const opsGET = makeOpsGet({ authorize: header => opsAuthorization(header, [process.env.OPS_MONITOR_SECRET, process.env.CRON_SECRET]), run:async test=>resultValue(await run(test)) });
