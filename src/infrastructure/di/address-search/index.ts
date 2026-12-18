import {makeSearchAddresses, makeResolveAddress} from '../../../application/address-search';
import {makeAddressSearchHandler, makeAddressDetailsHandler} from '../../../interface/address-search';
import {makeAddyRepository} from '../../address-search';
const key = process.env.ADDY_API_KEY?.trim();
const secret = process.env.ADDY_API_SECRET?.trim();
export const addyRepository = key && secret ? makeAddyRepository(key, secret, fetch) : null;
export const addressSearchGET = makeAddressSearchHandler(makeSearchAddresses(addyRepository), Boolean(addyRepository));
export const addressDetailsGET = makeAddressDetailsHandler(makeResolveAddress(addyRepository));
