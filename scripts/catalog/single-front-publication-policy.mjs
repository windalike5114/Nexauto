import { parseWiperTechKitSku } from './wipertech-sku-parser.mjs';

export function hasSingleFrontEvidence(records, length) {
  return records.some(record => (record.raw_skus ?? []).some(raw => {
    const parsed = parseWiperTechKitSku(raw);
    return parsed.ok && parsed.value.blades.some(blade => blade.position === 'center' && blade.lengthIn === length);
  }));
}

export function verifiedFrontShape({ count, driver, passenger, records = [], ownerConfirmed = false }) {
  if (!Number.isInteger(driver) || driver <= 0) throw new Error('Missing verified driver length');
  if (count === 1) {
    if (passenger !== null || (!ownerConfirmed && !hasSingleFrontEvidence(records, driver))) {
      throw new Error('Single front requires explicit centre-blade or owner evidence');
    }
  } else if (count !== 2 || !Number.isInteger(passenger) || passenger <= 0) {
    throw new Error('Pair requires both verified lengths');
  }
  return { count, driver, passenger };
}

export function retainedSingleRear(body, publishedRear) {
  // Do not carry a wagon rear mapping into a sedan/coupe/convertible front publication.
  return /^(?:sedan|coupe|convertible)$/i.test(body ?? '') ? null : publishedRear;
}
