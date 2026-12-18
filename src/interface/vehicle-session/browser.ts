import { globalVehicleContext,type VehicleContext } from '../../domain/vehicle';
import { restoreVehicleContext } from '../vehicle-client';
import { parseVehicleContext } from '../vehicle-context';
import { clearVehicleContext,readVehicleContextFromBrowser,saveVehicleContext,vehicleContextChangedEvent,vehicleContextStorageKey } from '../vehicle-context';
import type { VehicleSessionEvents,VehicleSessionPorts } from './session-state';

function subscribeVehicleEvents(events:VehicleSessionEvents) {
  const storage=(event:StorageEvent)=>{if(event.key===vehicleContextStorageKey||event.key===null)events.sync(readVehicleContextFromBrowser());};
  const changed=(event:Event)=>{
    if(!(event instanceof CustomEvent))return;
    let next:VehicleContext|null;
    try{next=globalVehicleContext(parseVehicleContext(JSON.stringify(event.detail)));}catch{return;}
    if(event.detail===null||next)events.sync(next);
  };
  const escape=(event:KeyboardEvent)=>{if(event.key==='Escape')events.escape();};
  window.addEventListener('storage',storage);window.addEventListener(vehicleContextChangedEvent,changed);
  window.addEventListener('hashchange',events.hash);window.addEventListener('keydown',escape);
  return ()=>{window.removeEventListener('storage',storage);window.removeEventListener(vehicleContextChangedEvent,changed);
    window.removeEventListener('hashchange',events.hash);window.removeEventListener('keydown',escape);};
}

export function browserVehiclePorts(navigate:VehicleSessionPorts['navigate'],publish:VehicleSessionPorts['publish']):VehicleSessionPorts {
  return {navigate,publish,save:saveVehicleContext,clear:clearVehicleContext,read:readVehicleContextFromBrowser,restore:restoreVehicleContext,
    editorHashMode:()=>window.location.hash==='#refine-vehicle'?'professional':window.location.hash==='#change-vehicle'?'quick':null,
    closeEditorHash:()=>{if(['#change-vehicle','#refine-vehicle'].includes(window.location.hash))window.history.replaceState(window.history.state,'',window.location.pathname+window.location.search);},
    subscribe:subscribeVehicleEvents};
}
