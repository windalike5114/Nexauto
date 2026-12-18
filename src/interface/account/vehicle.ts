import { makeRestoreSavedVehicle } from '../../application/vehicle-selection';
import { readMakes,readModels,readApplications } from '../vehicle-client';

export const restoreAccountVehicle = makeRestoreSavedVehicle({
  makes: async () => (await readMakes('/api/vehicles/makes')).makes,
  models: async makeId => (await readModels('/api/vehicles/models?makeId=' + encodeURIComponent(makeId))).models,
  applications: async query => (await readApplications('/api/vehicles/applications?' + new URLSearchParams({makeId:query.makeId,modelId:query.modelId,year:String(query.year)}))).applications,
});
