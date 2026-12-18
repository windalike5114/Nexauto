import { z } from 'zod';
import type { VehicleRateLimitStore } from '../../domain/vehicle-security';

// Redis time and one Lua invocation keep the rolling window atomic across instances.
export const vehicleWindowScript = `
local clock = redis.call('TIME')
local now = clock[1] * 1000 + math.floor(clock[2] / 1000)
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now - 60000)
local count = redis.call('ZCARD', KEYS[1])
if count >= 30 then
  local first = redis.call('ZRANGE', KEYS[1], 0, 0, 'WITHSCORES')
  return {0, 0, math.max(1, math.ceil((tonumber(first[2]) + 60000 - now) / 1000))}
end
redis.call('ZADD', KEYS[1], now, ARGV[1])
redis.call('PEXPIRE', KEYS[1], 60000)
return {1, 29 - count, 0}
`;
const reply = z.object({ result: z.tuple([z.literal(0).or(z.literal(1)),
  z.number().int().min(0).max(30), z.number().int().min(0).max(60)]) });
type Configuration = { url?: string; token?: string; namespace: string };

export function makeRedisVehicleLimiter(configuration: () => Configuration, transport: typeof fetch = fetch): VehicleRateLimitStore {
  return {
    async consume(endpoint, networkKey) {
      const { url, token, namespace } = configuration();
      if (!url || !token || !/^[a-f0-9]{64}$/.test(networkKey) || !/^[a-z0-9:_-]{1,100}$/.test(namespace)) {
        throw new Error('Vehicle limit storage unavailable');
      }
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.search || parsed.hash) {
        throw new Error('Vehicle limit storage unavailable');
      }
      const response = await transport(parsed, {
        method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(3000),
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(['EVAL', vehicleWindowScript, '1', `${namespace}:${endpoint}:${networkKey}`, crypto.randomUUID()]),
      });
      if (!response.ok) throw new Error('Vehicle limit storage unavailable');
      const [allowed, remaining, retryAfter] = reply.parse(await response.json()).result;
      return { allowed: allowed === 1, remaining, retryAfter };
    },
  };
}
