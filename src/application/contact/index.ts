import {contactMessageWithVehicle,type ContactCommand,type ContactRepository,type ContactError} from '../../domain/contact';
import type {VehicleContext} from '../../domain/vehicle';
import type {Result} from '../../domain/result';
export function makeSubmitContact(repository:ContactRepository,vehicle:()=>Promise<VehicleContext|null>){
  return async(command:ContactCommand):Promise<Result<void,ContactError>>=>{
    try{
      const {vehicle:manual,...input}=command;
      const enquiry={...input,message:contactMessageWithVehicle(input.message,await vehicle(),manual)};
      try{await repository.save(enquiry);}catch{/* Mail remains available before the optional enquiry table migration. */}
      await repository.send(enquiry);
      return {ok:true,value:undefined};
    }catch{return {ok:false,error:{code:'CONTACT_UNAVAILABLE'}};}
  };
}
