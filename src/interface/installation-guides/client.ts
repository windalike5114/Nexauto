import { z } from 'zod';
import type { VehicleContext } from '../../domain/vehicle';
import type { GuideMatch } from '../../domain/installation-guides';

const matchSchema = z.union([
  z.object({ status: z.literal('matched'), topicId: z.string().regex(/^wipers\/adapter-(?:0[1-9]|1[0-8])$/) }),
  z.object({ status: z.enum(['none', 'missing', 'partial', 'ambiguous', 'unavailable']) }),
]);
const responseSchema = z.object({ ok: z.literal(true), data: matchSchema });

export async function readRefinedInstallationGuide(vehicle: VehicleContext, signal: AbortSignal): Promise<GuideMatch> {
  const response = await fetch('/api/installation-guides/match', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(vehicle), signal,
  });
  if (!response.ok) throw new Error('Guide match unavailable');
  return responseSchema.parse(await response.json()).data;
}

export function guideNumberFromTopic(match: GuideMatch): string | null {
  return match.status === 'matched' ? /^wipers\/adapter-(\d{2})$/.exec(match.topicId)?.[1] ?? null : null;
}

export function guideNumberFromHash(hash: string, guides: { number: string }[]): string | null {
  const number = /^#adapter-(\d{2})$/.exec(hash)?.[1];
  return number && guides.some(guide => guide.number === number) ? number : null;
}
