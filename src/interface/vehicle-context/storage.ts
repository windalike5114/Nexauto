import { globalVehicleContext,type VehicleContext } from '../../domain/vehicle';
import { parseVehicleContext,encodeVehicleContextCookie } from './schemas';
export const vehicleContextStorageKey='nexauto.vehicle-context.v3';
export const vehicleContextCookieKey='nexauto_vehicle_context_v3';
export const vehicleContextChangedEvent='nexauto:vehicle-context-changed';

export function persistVehicleContextCookie(context:VehicleContext) {
  const encoded=encodeVehicleContextCookie(context);if(!encoded||encoded.length>3800)return false;
  try{document.cookie=`${vehicleContextCookieKey}=${encoded}; Max-Age=31536000; Path=/; SameSite=Lax`;
    return document.cookie.split(';').some(field=>field.trim()===`${vehicleContextCookieKey}=${encoded}`);
  }catch{return false;}
}
export function saveVehicleContext(context:VehicleContext) {
  const complete=globalVehicleContext(parseVehicleContext(JSON.stringify(context)));
  if(!complete||!persistVehicleContextCookie(complete))return false;
  try{window.localStorage.setItem(vehicleContextStorageKey,JSON.stringify(complete));}catch{/* Cookie persistence remains available. */}
  window.dispatchEvent(new CustomEvent(vehicleContextChangedEvent,{detail:complete}));return true;
}
export function readVehicleContextFromBrowser() {
  try{return globalVehicleContext(parseVehicleContext(window.localStorage.getItem(vehicleContextStorageKey)));}catch{return null;}
}
export function clearVehicleContext() {
  try{window.localStorage.removeItem(vehicleContextStorageKey);}catch{/* Storage may be disabled. */}
  try{document.cookie=`${vehicleContextCookieKey}=; Max-Age=0; Path=/; SameSite=Lax`;}catch{/* Keep the in-memory clear usable. */}
  window.dispatchEvent(new CustomEvent(vehicleContextChangedEvent,{detail:null}));
}
