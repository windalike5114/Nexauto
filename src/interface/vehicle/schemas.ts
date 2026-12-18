import { z } from 'zod';

const makeId = z.string().regex(/^mk_[0-9a-f]{20}$/);
const modelId = z.string().regex(/^md_[0-9a-f]{20}$/);
const catalog = z.literal('friendly-20261027').optional();
export const legacyInput = {
  makes:z.strictObject({}), models:z.strictObject({makeId}), years:z.strictObject({makeId,modelId}),
};
const option = z.object({ id: z.string(), name: z.string() });
export const model = option.extend({ aliases: z.array(z.string()), modelIds: z.array(z.string()) });
export const catalogOutput = z.union([
  z.object({ makes: z.array(option).max(100) }),
  z.object({ models: z.array(model).max(500) }),
  z.object({ years: z.array(z.number().int()).max(500) }),
]);
export const application = z.object({
  id: z.string(), seriesId: z.string().nullable(), seriesName: z.string(),
  powertrainId: z.string(), engine: z.string(), variantId: z.string(), variantName: z.string(),
  bodyStyle: z.string(), driveType: z.string(), vehicleClass: z.string(), displayEngine: z.string().optional(),
});
export const applicationsOutput = z.object({ applications: z.array(application).max(500) });
export const applicationGroupsOutput = z.array(z.object({ id:z.string(),name:z.string(),applicationIds:z.array(z.string()).max(500) })).max(500);

export function catalogInput() {
  return z.strictObject({ makeId: makeId.optional(), modelId: modelId.optional(), catalog })
    .refine(query => !query.modelId || Boolean(query.makeId));
}
export function applicationsInput(currentYear: number) {
  return z.strictObject({ makeId, modelId, catalog, year: z.string().regex(/^\d{4}$/)
    .transform(Number).pipe(z.number().int().min(1886).max(currentYear + 2)) });
}

// Parse entries rather than Object.fromEntries so duplicate keys remain invalid.
export function queryInput(params: URLSearchParams) {
  return z.array(z.tuple([z.string(), z.string()])).refine(entries =>
    new Set(entries.map(([key]) => key)).size === entries.length)
    .transform(entries => Object.fromEntries(entries)).safeParse([...params]);
}
