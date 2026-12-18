import { z } from 'zod';

export const applicationRows = z.array(z.object({
  application_id: z.string(), model_id: z.string(),
  model: z.object({ make_id: z.string(), status: z.string(), make: z.object({ status: z.string() }) }),
  series: z.object({ series_id: z.string(), display_name: z.string(), status: z.string() }).nullable(),
  powertrain: z.object({ powertrain_id: z.string(), raw_name: z.string(), display_name: z.string(), short_display_name: z.string() }),
  variant: z.object({ variant_id: z.string(), display_name: z.string(), body_style: z.string().nullable(), drive_type: z.string().nullable(), vehicle_class: z.string().nullable() }),
}));
