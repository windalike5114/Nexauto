import { z } from 'zod';
import type { VehicleTokenVerifier } from '../../domain/vehicle-security';

type Configuration = { secret?: string; hostnames: string[]; production: boolean };
const verification = z.object({ success: z.boolean(), hostname: z.string().optional(), action: z.string().optional(),
  cdata: z.string().optional(), 'error-codes': z.array(z.string()).optional() });
const testSecrets = new Set(['1x0000000000000000000000000000000AA',
  '2x0000000000000000000000000000000AA', '3x0000000000000000000000000000000AA']);

export function makeTurnstileVerifier(configuration: () => Configuration, transport: typeof fetch = fetch): VehicleTokenVerifier {
  return {
    async verify(input) {
      const { secret, hostnames, production } = configuration();
      if (!secret || !hostnames.length || production && (testSecrets.has(secret)
        || hostnames.some(host => ['localhost', '127.0.0.1'].includes(host)))) {
        throw new Error('Vehicle verification unavailable');
      }
      if (!input.token.length || input.token.length > 2048 || !hostnames.includes(input.hostname)) return false;
      const response = await transport('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(10000),
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ secret, response: input.token, remoteip: input.ip, idempotency_key: crypto.randomUUID() }),
      });
      if (!response.ok) throw new Error('Vehicle verification unavailable');
      const result = verification.parse(await response.json());
      if (result['error-codes']?.some(code => ['invalid-input-secret', 'missing-input-secret', 'internal-error'].includes(code))) {
        throw new Error('Vehicle verification unavailable');
      }
      // Official dummy keys are restricted to explicitly non-production loopback requests.
      const localTest = !production && testSecrets.has(secret) && ['localhost', '127.0.0.1'].includes(input.hostname);
      return result.success && (localTest || result.hostname === input.hostname
        && result.action === 'vehicle_applications' && result.cdata === input.binding);
    },
  };
}
