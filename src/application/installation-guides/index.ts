import { isGuideRefinement, matchFrontInstallationGuide, type InstallationGuideRepository, type GuideMatch, type GuideReadError } from '../../domain/installation-guides';
import type { FitmentRepository } from '../../domain/fitment';
import type { Result } from '../../domain/result';
import type { VehicleContext } from '../../domain/vehicle';

export function makeReadInstallationGuide(repository: InstallationGuideRepository, fitment: Pick<FitmentRepository, 'wipers'>) {
  return async (ids: string[]): Promise<Result<GuideMatch, GuideReadError>> => {
    if (!ids.length) return { ok: true, value: { status: 'none' } };
    try {
      const [mappings, evidence] = await Promise.all([repository.mappings('wipers', 'front'), fitment.wipers(ids)]);
      return { ok: true, value: matchFrontInstallationGuide(ids, evidence, mappings) };
    } catch {
      return { ok: false, error: { code: 'GUIDE_UNAVAILABLE' } };
    }
  };
}

type VehicleResolver = (vehicle: VehicleContext | null) => Promise<Result<{ applications: { id: string }[] } | null, unknown>>;
export function makeReadVehicleInstallationGuide(read: ReturnType<typeof makeReadInstallationGuide>, resolve: VehicleResolver) {
  return async (vehicle: VehicleContext | null, draft?: VehicleContext): Promise<Result<GuideMatch, GuideReadError>> => {
    if (draft && !isGuideRefinement(vehicle, draft)) return { ok: false, error: { code: 'INVALID_GUIDE_SELECTION' } };
    if (!vehicle) return { ok: true, value: { status: 'none' } };
    try {
      const selection = await resolve(draft ?? vehicle);
      if (!selection.ok || !selection.value) return { ok: false, error: { code: 'GUIDE_UNAVAILABLE' } };
      return await read(selection.value.applications.map(application => application.id));
    } catch { return { ok: false, error: { code: 'GUIDE_UNAVAILABLE' } }; }
  };
}
