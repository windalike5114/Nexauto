import { sameVehicleContext,type VehicleBootstrap,type VehicleContext } from '../../domain/vehicle';
import { updateVehicleView,closeVehicleEditor,type VehicleSession } from './session-state';
import { verifyVehicleSession } from './session-actions';

function syncVehicleSession(session:VehicleSession,next:VehicleContext|null) {
  if(sameVehicleContext(session.current,next))return;
  session.revision++;session.current=next;session.pendingServer={vehicle:next};
  updateVehicleView(session,{vehicle:next,changing:false,retrying:false,contextError:''});
  if(next)void verifyVehicleSession(session,next);else{session.ports.clear();session.ports.navigate(true);}
}

function syncEditorHash(session:VehicleSession) {
  const mode=session.ports.editorHashMode();
  if(mode)updateVehicleView(session,{selectionSession:session.view.selectionSession+1,changing:true,editorMode:mode});
  else if(session.isHashEditor)updateVehicleView(session,{changing:false});
  session.isHashEditor=mode!==null;
}

export function mountVehicleSession(session:VehicleSession,bootstrap:VehicleBootstrap) {
  session.isMounted=true;session.saved=bootstrap.savedVehicle;
  const isStale=session.pendingServer&&!sameVehicleContext(session.pendingServer.vehicle,bootstrap.vehicle??bootstrap.savedVehicle);
  if(!isStale)session.pendingServer=null;
  if(isStale)updateVehicleView(session,{ready:true});
  else if(bootstrap.status==='valid'&&bootstrap.vehicle){
    session.current=bootstrap.vehicle;session.ports.save(bootstrap.vehicle);updateVehicleView(session,{vehicle:bootstrap.vehicle,contextError:'',ready:true});
  }else if(bootstrap.status==='invalid'){
    session.current=null;session.ports.clear();updateVehicleView(session,{vehicle:null,contextError:'Your saved vehicle has changed. Please choose it again.',ready:true});
  }else{
    const fallback=bootstrap.savedVehicle??session.ports.read();session.current=fallback;updateVehicleView(session,{vehicle:fallback,ready:true});
    if(bootstrap.status==='unavailable')updateVehicleView(session,{contextError:'Your saved vehicle could not be checked. Please retry.'});
    else if(fallback)void verifyVehicleSession(session,fallback);
  }
  syncEditorHash(session);
  const unsubscribe=session.ports.subscribe({sync:next=>syncVehicleSession(session,next),hash:()=>syncEditorHash(session),escape:()=>closeVehicleEditor(session)});
  return ()=>{session.isMounted=false;session.revision++;unsubscribe();};
}
