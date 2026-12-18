import type { WiperSet } from '../storefront';
import type { FitmentProduct } from './types';
export function frontWiperFitmentProduct(set: WiperSet): FitmentProduct {
    return { sku: set.sku, category: 'wipers', ...(set.setType === 'front_single' ? { frontSingle: set.driverLengthIn }
            : set.passengerLengthIn === null ? {} : { frontPair: [set.driverLengthIn, set.passengerLengthIn] }) };
}
