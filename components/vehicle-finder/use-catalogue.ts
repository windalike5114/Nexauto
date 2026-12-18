'use client';
import { useMemo } from 'react';
import type { FriendlyVehicleGroup } from '@/src/domain/fitment';
import { useVehicleLookup,readMakes,readModels,readYears,readApplications } from '@/src/interface/vehicle-client';

export function useFinderCatalogue(makeId: string,modelId: string,year: string) {
  const makes = useVehicleLookup('/api/vehicles/makes',readMakes);
  const models = useVehicleLookup(makeId ? '/api/vehicles/models?makeId=' + encodeURIComponent(makeId) : '',readModels);
  const years = useVehicleLookup(makeId && modelId ? '/api/vehicles/years?' + new URLSearchParams({makeId,modelId}) : '',readYears);
  const model = models.value?.models.find(model => model.id === modelId || model.modelIds.includes(modelId));
  const key = makeId && model && years.value?.years.includes(Number(year)) ? '/api/vehicles/applications?' + new URLSearchParams({makeId,modelId,year,catalog:'friendly-20261027'}) : '';
  const applications = useVehicleLookup(key,readApplications);
  const catalogue = useMemo(() => {
    const values = applications.value?.applications ?? [];
    const groups:FriendlyVehicleGroup[] = applications.value?.groups.map(group => ({id:group.id,name:group.name,
      applications:values.filter(app => group.applicationIds.includes(app.id))})) ?? [];
    return {makes:makes.value?.makes ?? [],models:models.value?.models ?? [],years:years.value?.years ?? [],applications:values,groups};
  },[makes.value,models.value,years.value,applications.value]);
  const lookups = [makes,models,years,applications],failed = lookups.filter(lookup => lookup.error);
  const error = failed[0]?.error || (applications.value && !catalogue.applications.length ? 'No vehicle configurations found for this year.'
    : year && years.value && !catalogue.years.includes(Number(year)) ? 'This year is no longer listed. Please select the year again.' : '');
  return {catalogue,isBusy:lookups.some(lookup => lookup.pending),isModelsLoading:models.pending,isYearsLoading:years.pending,error,
    canRetry:failed.some(lookup => lookup.canRetry),retry:() => failed.forEach(lookup => lookup.retry())};
}
