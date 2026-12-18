import type { VehicleContext, VehicleRepository, VehicleSelection, VehicleSelectionError } from '../../domain/vehicle';
import type { Result } from '../../domain/result';
import { groupFriendlyApplications, selectionApplications, sharedVehicleDetails } from '../../domain/fitment';
export function makeResolveVehicleSelection(repository: Pick<VehicleRepository, 'applications' | 'makes' | 'models'>) {
    return async (context: VehicleContext | null): Promise<Result<VehicleSelection | null, VehicleSelectionError>> => {
        if (!context)
            return { ok: true, value: null };
        try {
            const [applications, makes, models] = await Promise.all([
                repository.applications({ makeId: context.makeId, modelId: context.modelId, year: Number(context.year) }), repository.makes(), repository.models(context.makeId),
            ]);
            const members = selectionApplications(applications, context);
            if (!members.length || (context.variantGroup && !context.applicationId && !context.applicationIds?.length))
                return { ok: true, value: null };
            const group = context.variantGroup ? groupFriendlyApplications(applications).find(group => group.id === context.variantGroup) : null;
            const make = makes.find(make => make.id === context.makeId), model = models.find(model => model.modelIds.includes(context.modelId));
            if (!make || !model)
                return { ok: true, value: null };
            const exact = members.length === 1 ? members[0] : undefined;
            if (!exact && !group) return { ok: true, value: null };
            return { ok: true, value: { applications: members, vehicle: { makeId: make.id, modelId: context.modelId, make: make.name, model: model.name, year: context.year,
                        variantGroup: group?.id, versionLabel: group?.name ?? groupFriendlyApplications(members).map(group => group.name).join(' / '), applicationIds: members.map(app => app.id), applicationId: exact?.id,
                        generationId: exact?.seriesId ?? undefined, variantId: exact?.variantId, ...sharedVehicleDetails(members),
                        bodyConfiguration: group?.name ?? [exact?.bodyStyle, exact?.driveType].filter(Boolean).join(' · ') } } };
        }
        catch {
            return { ok: false, error: { code: 'VEHICLE_SELECTION_UNAVAILABLE' } };
        }
    };
}
