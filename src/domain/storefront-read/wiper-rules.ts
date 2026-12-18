import type {WiperSet} from '../storefront';
export const APPROVED_FRONT_WIPER_LENGTHS = new Set([12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 26, 27, 28, 30]);
export const APPROVED_REAR_WIPER_LENGTHS = new Set([8, 10, 11, 12, 13, 14, 15, 16]);
export function buildWiperFrontPairSku(driverLengthIn: number, passengerLengthIn: number) {
  const shortLength = Math.min(driverLengthIn, passengerLengthIn);
  const longLength = Math.max(driverLengthIn, passengerLengthIn);

  return `WPFP${formatSkuLength(shortLength)}${formatSkuLength(longLength)}`;
}

export function isApprovedFrontPair(driverLengthIn: number, passengerLengthIn: number) {
  return APPROVED_FRONT_WIPER_LENGTHS.has(driverLengthIn) && APPROVED_FRONT_WIPER_LENGTHS.has(passengerLengthIn);
}

export function isApprovedWiperSet(wiperSet: WiperSet) {
  const front = wiperSet.setType==='front_single'
    ? wiperSet.passengerLengthIn===null && wiperSet.rearLengthIn===null && APPROVED_FRONT_WIPER_LENGTHS.has(wiperSet.driverLengthIn)
      && wiperSet.sku===buildWiperFrontSingleSku(wiperSet.driverLengthIn)
    : wiperSet.passengerLengthIn!==null && isApprovedFrontPair(wiperSet.driverLengthIn,wiperSet.passengerLengthIn);
  return front
    && (wiperSet.rearLengthIn === null || APPROVED_REAR_WIPER_LENGTHS.has(wiperSet.rearLengthIn));
}

export function buildWiperFrontSingleSku(length:number) { return `WPFP00${formatSkuLength(length).padStart(2,'0')}`; }
export function parseWiperFrontSingleSku(value:string) {
  const match=/^WPFP00(\d{2})$/.exec(value.toUpperCase());
  const length=match?Number(match[1]):0;
  return APPROVED_FRONT_WIPER_LENGTHS.has(length)?length:null;
}

export function parseWiperFrontPairSku(value: string) {
  const match = value.toUpperCase().match(/^WPFP(\d{2})(\d{2})$/);
  if (!match) return null;
  const first = Number(match[1]);
  const second = Number(match[2]);
  if (!isApprovedFrontPair(first, second)) return null;
  return { shortLength: Math.min(first, second), longLength: Math.max(first, second) };
}

export function formatSkuLength(length: number) {
  return Number.isInteger(length) ? String(length) : String(length).replace(".", "P");
}
