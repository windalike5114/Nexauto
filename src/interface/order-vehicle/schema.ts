import { z } from 'zod';

const detail = z.string().trim().min(1).nullable();
const application = z.object({
  id: z.string().min(1), seriesId: detail, series: detail,
  engineId: z.string(), engine: detail, variantId: z.string(), variant: detail,
  body: detail, drive: detail, vehicleClass: detail,
});

export const orderVehicleSnapshotSchema = z.object({
  version: z.literal(1), selection: z.enum(['exact', 'range']),
  makeId: z.string().min(1), modelId: z.string().min(1),
  make: z.string().min(1), model: z.string().min(1), year: z.number().int().min(1886).max(2100),
  versionLabel: detail, applicationId: detail, series: detail, engine: detail, variant: detail,
  applications: z.array(application).min(1).max(500),
}).refine(value => new Set(value.applications.map(application => application.id)).size === value.applications.length)
  .refine(value => value.selection === 'exact'
    ? value.applications.length === 1 && value.applicationId === value.applications[0]?.id
    : value.applications.length > 1 && value.applicationId === null);
