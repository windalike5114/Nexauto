import type { WiperEvidence } from '../fitment';
import { isCompleteVehicleContext, type VehicleContext } from '../vehicle';

export type InstallationTopic = { id: string; category: string; position: string | null };
export type ConnectorGuideMapping = { topic: InstallationTopic; codes: string[] };
export interface InstallationGuideRepository {
  mappings(category: string, position: string): Promise<ConnectorGuideMapping[]>;
}
export type GuideMatch =
  | { status: 'matched'; topicId: string }
  | { status: 'none' | 'missing' | 'partial' | 'ambiguous' | 'unavailable' };
export type GuideReadError = { code: 'GUIDE_UNAVAILABLE' | 'INVALID_GUIDE_SELECTION' };

export function matchFrontInstallationGuide(ids: string[], evidence: WiperEvidence[], mappings: ConnectorGuideMapping[]): GuideMatch {
  if (!ids.length) return { status: 'none' };
  const topics = new Set<string>();
  let incomplete = false;
  for (const id of new Set(ids)) {
    const rows = evidence.filter(row => row.applicationId === id);
    if (!rows.length) incomplete = true;
    for (const row of rows) {
      const code = row.frontConnector?.trim().toUpperCase();
      const matches = mappings.filter(mapping => mapping.topic.category === 'wipers' && mapping.topic.position === 'front'
        && code && mapping.codes.includes(code));
      if (!matches.length) incomplete = true;
      for (const mapping of matches) topics.add(mapping.topic.id);
    }
  }
  if (topics.size > 1) return { status: 'ambiguous' };
  const topicId = [...topics][0];
  if (!topicId) return { status: 'missing' };
  return incomplete ? { status: 'partial' } : { status: 'matched', topicId };
}

export function isGuideRefinement(anchor: VehicleContext | null, draft: VehicleContext): boolean {
  if (!anchor || !isCompleteVehicleContext(draft)) return false;
  const ids = anchor.applicationIds ?? (anchor.applicationId ? [anchor.applicationId] : []);
  return anchor.makeId === draft.makeId && anchor.modelId === draft.modelId && anchor.year === draft.year
    && ids.includes(draft.applicationId);
}
