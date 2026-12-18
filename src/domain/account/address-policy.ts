import type { CustomerAddressInput } from './inputs';
export function addressFingerprint(address: CustomerAddressInput) {
  return [
    address.recipientName,
    address.line1,
    address.line2 ?? "",
    address.suburb ?? "",
    address.city,
    address.postcode,
    address.country
  ]
    .map((value) => value.trim().toLowerCase())
    .join("|");
}
