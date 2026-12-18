import { z } from 'zod';

export const accountVehicleSchema = z.object({ id: z.string(), applicationId: z.string().nullable(), label: z.string().nullable(), make: z.string(), model: z.string(),
  year: z.number().int(), isDefault: z.boolean(), lastUsedAt: z.string().nullable().transform(value => value ?? '') });
const order = z.object({ id: z.string(), orderNumber: z.string(), orderDate: z.string(), status: z.string(), paymentStatus: z.string(),
  fulfillmentStatus: z.string().nullable(), statusDescription: z.string(), vehicle: z.string().nullable(), products: z.array(z.string()), total: z.number().finite() });
export const accountResponseSchema = z.object({ user: z.object({ id: z.string(), email: z.string() }),
  profile: z.object({ id: z.string(), email: z.string(), name: z.string().nullable() }), vehicles: z.array(accountVehicleSchema).max(1000), orders: z.array(order).max(100),
  rewards: z.object({ welcome: z.object({ percentOff: z.number().positive().max(100), status: z.enum(['available','used','unavailable']) }) }) });
