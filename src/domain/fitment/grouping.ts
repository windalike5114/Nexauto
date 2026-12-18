import type { FriendlyApplication, FriendlyVehicleGroup } from './types';
export function knownVehicleDetail(value: string) {
  const text = value.trim();
  return text && !/^(unknown|unspecified|not specified|n\/a|none|-)$/i.test(text) ? text : '';
}
export function sharedVehicleDetails(applications: FriendlyApplication[]) {
  function shared(key: 'seriesName' | 'engine' | 'variantName') {
    const values = applications.map(app => knownVehicleDetail(app[key]));
    return values.length && values.every(value => value && value === values[0]) ? values[0] : undefined;
  }
  return { chassis: shared('seriesName'), engine: shared('engine'), variantName: shared('variantName') };
}
export function friendlyEngine(app: FriendlyApplication) {
  const label = app.displayEngine?.trim() || (app.engine.split(/\s*[—–]\s*|\s+-\s+/)[0] ?? '').replace(/\s*\d+[- ]cyl(?:inders?)?/gi, '').replace(/\s+/g, ' ').trim();
  return knownVehicleDetail(label);
}
export function groupFriendlyApplications(applications: FriendlyApplication[]): FriendlyVehicleGroup[] {
  const groups = new Map<string, FriendlyVehicleGroup>();
  for (const app of applications) {
    const engine = friendlyEngine(app), body = knownVehicleDetail(app.bodyStyle), drive = knownVehicleDetail(app.driveType);
    const complete = Boolean(body && engine && drive);
    const parts = [body || knownVehicleDetail(app.variantName) || 'Vehicle configuration', engine, drive].filter(Boolean);
    // Preserve old group keys; unknown identities stay distinct.
    const id = JSON.stringify([app.bodyStyle.toLowerCase(), engine.toLowerCase(), app.driveType.toLowerCase(), app.vehicleClass.toLowerCase(), complete ? '' : app.id]);
    const group = groups.get(id) ?? { id, name: parts.join(' · '), applications: [] };
    if (!group.applications.some(member => member.id === app.id)) group.applications.push(app);
    groups.set(id, group);
  }
  const result = [...groups.values()];
  for (const group of result) if (result.some(other => other.id !== group.id && other.name === group.name)) {
    const labels = [...new Set(group.applications.map(app => knownVehicleDetail(app.seriesName) || knownVehicleDetail(app.engine) || knownVehicleDetail(app.variantName)).filter(Boolean))].sort();
    group.name += ` · ${labels.join(' / ') || group.applications.map(app => app.id).sort().join(' / ')}`;
  }
  return result.sort((a, b) => a.name.localeCompare(b.name));
}
export function selectionApplications(applications: FriendlyApplication[], selection: { variantGroup?: string; applicationIds?: string[]; applicationId?: string }) {
  const requested = [...new Set(selection.applicationIds?.length ? selection.applicationIds : selection.applicationId ? [selection.applicationId] : [])];
  if (selection.applicationId && requested.some(id => id !== selection.applicationId)) return [];
  const available = selection.variantGroup ? groupFriendlyApplications(applications).find(group => group.id === selection.variantGroup)?.applications ?? [] : applications;
  if (!requested.length) return selection.variantGroup ? available : [];
  if (!requested.every(id => available.some(app => app.id === id))) return [];
  return available.filter(app => requested.includes(app.id));
}
