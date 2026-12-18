type SessionCustomer={id:string;email:string|null;emailVerified:boolean;registeredAt?:string};
export function checkoutCustomer(user:SessionCustomer|null,email:string|undefined){
  // An unverified sign-in identifies a session, but does not prove ownership of its email.
  const verified=user?.emailVerified&&user.email?user:null;
  return {email:verified?.email??email??null,userId:verified?.id??null,registeredAt:verified?.registeredAt};
}
