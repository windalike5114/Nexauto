import 'server-only';
import { vehicleRepository } from '@/src/infrastructure/di/vehicle';
export const listPublicVehicleMakes = vehicleRepository.makes;
export const listPublicVehicleModels = vehicleRepository.models;
export const listPublicVehicleYears = vehicleRepository.years;
