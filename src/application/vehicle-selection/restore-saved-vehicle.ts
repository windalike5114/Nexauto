import type { VehicleContext,VehicleRepository } from '../../domain/vehicle';
import type { Result } from '../../domain/result';
import { groupFriendlyApplications,sharedVehicleDetails } from '../../domain/fitment';

type SavedVehicle = { make: string; model: string; year: number; applicationId: string | null };
type RestoreError = { code: 'SAVED_VEHICLE_NOT_FOUND' | 'SAVED_VEHICLE_UNAVAILABLE' };
const sameText = (left: string,right: string) => left.trim().toLowerCase() === right.trim().toLowerCase();

export function makeRestoreSavedVehicle(repository: Pick<VehicleRepository,'makes'|'models'|'applications'>) {
  return async (saved: SavedVehicle): Promise<Result<VehicleContext,RestoreError>> => {
    try {
      const makes = await repository.makes();
      const make = makes.find(value => sameText(value.name,saved.make));
      if (!make) return { ok: false,error: { code: 'SAVED_VEHICLE_NOT_FOUND' } };
      const models = await repository.models(make.id);
      const model = models.find(value => sameText(value.name,saved.model) || value.aliases.some(alias => sameText(alias,saved.model)));
      if (!model) return { ok: false,error: { code: 'SAVED_VEHICLE_NOT_FOUND' } };
      const applications = await repository.applications({makeId:make.id,modelId:model.id,year:saved.year});
      const exact = applications.find(value => value.id === saved.applicationId);
      if (!exact) return { ok: false,error: { code: 'SAVED_VEHICLE_NOT_FOUND' } };
      const versionLabel = groupFriendlyApplications([exact])[0]?.name ?? exact.variantName;
      return { ok: true,value: { makeId:make.id,modelId:model.id,make:make.name,model:model.name,year:String(saved.year),
        applicationId:exact.id,applicationIds:[exact.id],generationId:exact.seriesId ?? undefined,variantId:exact.variantId,
        versionLabel,bodyConfiguration:versionLabel,...sharedVehicleDetails([exact]) } };
    } catch { return { ok: false,error: { code: 'SAVED_VEHICLE_UNAVAILABLE' } }; }
  };
}
