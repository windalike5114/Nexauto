import type { WiperSet, SelectedAttributes } from './index';
export function frontWiperLengthLabel(set: Pick<WiperSet, 'driverLengthIn' | 'passengerLengthIn'>) {
    return set.passengerLengthIn === null ? `${set.driverLengthIn}″` : `${set.driverLengthIn}″ + ${set.passengerLengthIn}″`;
}
export function frontWiperTitle(set: Pick<WiperSet, 'setType'>) {
    return set.setType === 'front_single' ? 'Premium Front Windscreen Wiper Blade' : 'Premium Front Windscreen Wiper Blade Pair';
}
export function frontWiperListingTitle(set: Pick<WiperSet, 'setType' | 'driverLengthIn' | 'passengerLengthIn'>) {
    return `Front Wiper ${set.setType === 'front_single' ? 'Blade' : 'Pair'} ${frontWiperLengthLabel(set)}`;
}
export function frontWiperAttributes(set: Pick<WiperSet, 'driverLengthIn' | 'passengerLengthIn' | 'setType'>): SelectedAttributes {
    return { driver_length: `${set.driverLengthIn}"`, ...(set.setType === 'front_single' ? { front_blade_count: 1 } : {}),
        ...(set.passengerLengthIn === null ? {} : { passenger_length: `${set.passengerLengthIn}"` }) };
}
export function frontWiperCatalogueAttributes(set: Pick<WiperSet, 'driverLengthIn' | 'passengerLengthIn' | 'setType'>): Record<string, string[]> {
    return { driver_length: [`${set.driverLengthIn}″`], ...(set.setType === 'front_single' ? { front_blade_count: ['1'] } : {}),
        ...(set.passengerLengthIn === null ? {} : { passenger_length: [`${set.passengerLengthIn}″`] }) };
}
