export type { AccountAddress,LegacyAddress } from './schemas';
export { accountAddressSchema,addressListSchema,addressImportSchema } from './schemas';
export { readAccountAddresses,saveAccountAddress,deleteAccountAddress,defaultAccountAddress,importAccountAddresses } from './client';
export { readSavedAddresses,markAddressMigrationComplete } from './storage';
export { mergeAccountAddress,formatAccountAddress,addressFormPayload } from './presentation';
export {makeAddressHandlers} from './handlers';
