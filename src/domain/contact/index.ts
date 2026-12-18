import {vehicleContextDetails,vehicleContextLabel,type VehicleContext} from '../vehicle';
export type ContactEnquiry={name:string;email:string;partOrSku:string;message:string;sourcePage:string;sourceUrl:string;
  productName:string;productSku:string};
export type ContactCommand=ContactEnquiry&{vehicle:string};
export interface ContactRepository {save(input:ContactEnquiry):Promise<void>;send(input:ContactEnquiry):Promise<void>}
export type ContactError={code:'CONTACT_UNAVAILABLE'};
export function contactMessageWithVehicle(message:string,vehicle:VehicleContext|null,manualVehicle=''){
  const label=vehicle?[vehicleContextLabel(vehicle),vehicleContextDetails(vehicle)].filter(Boolean).join(' · '):manualVehicle.trim();
  return label?`Vehicle: ${label}\n\n${message}`:message;
}
