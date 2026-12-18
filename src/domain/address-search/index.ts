export type AddressCandidate = {placeId: string; formatted: string};
export type AddyAddress = {
  id: string; dpid: string | null; linzId: string | null;
  unit: string; floor: string; building: string; ruralDelivery: string;
  isPostal: boolean; type: string;
};
export type AddressSuggestion = AddressCandidate & {
  line1: string; line2: string; suburb: string; city: string; region: string; postcode: string;
  addy: AddyAddress;
};
export interface AddressSearchRepository {
  search(query: string): Promise<AddressCandidate[]>;
  resolve(placeId: string): Promise<AddressSuggestion | null>;
}
export type AddressSearchError = {code: 'ADDRESS_SEARCH_UNAVAILABLE' | 'ADDRESS_NOT_FOUND'};
