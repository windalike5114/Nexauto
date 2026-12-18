export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const VEHICLE_APPLICATION_PATTERN = /^ap_[0-9a-f]{20}$/;
export function isLooseUuid(value: string | null | undefined) { return Boolean(value && UUID_PATTERN.test(value)); }
export function isVehicleCatalogApplicationId(value: unknown): value is string {
    return typeof value === 'string' && VEHICLE_APPLICATION_PATTERN.test(value);
}
export function isSupportedVehicleApplicationId(value: unknown): value is string {
    return typeof value === 'string' && (isVehicleCatalogApplicationId(value) || isLooseUuid(value));
}
