import type { VehicleOption } from '../vehicle';

function searchKey(value: string) {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase('en-NZ').replace(/[^\p{L}\p{N}]/gu, '');
}

export function searchFinderOptions(options: readonly VehicleOption[], query: string) {
  const terms = query.trim().split(/\s+/).map(searchKey).filter(Boolean);
  return options.filter(option => terms.every(term => searchKey(option.name).includes(term)));
}
