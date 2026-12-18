import { legacyAddressSchema,type LegacyAddress } from './schemas';

export function readSavedAddresses(email:string):{addresses:LegacyAddress[];isComplete:boolean} {
  try {
    const raw=window.localStorage.getItem('nexauto-addresses-'+email);
    const parsed:unknown=raw?JSON.parse(raw):[];
    const addresses=Array.isArray(parsed)?parsed.flatMap(value=>{
      const checked=legacyAddressSchema.safeParse(value);return checked.success?[checked.data]:[];
    }):[];
    return {addresses,isComplete:window.localStorage.getItem('nexauto_address_migration_v1:'+email.trim().toLowerCase())==='complete'};
  }catch{return {addresses:[],isComplete:false};}
}
export function markAddressMigrationComplete(email:string) {
  try{window.localStorage.setItem('nexauto_address_migration_v1:'+email.trim().toLowerCase(),'complete');}catch{/* The server remains responsible for import deduplication. */}
}
