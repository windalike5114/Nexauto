import { globalVehicleContext,type VehicleContext } from '../../domain/vehicle';
import { updateVehicleView,closeVehicleEditor,type VehicleSession } from './session-state';

export async function verifyVehicleSession(session:VehicleSession,candidate:VehicleContext) {
  const revision=++session.revision;updateVehicleView(session,{retrying:true});
  try{
    const next=await session.ports.restore(candidate);
    if(!session.isMounted||session.revision!==revision)return;
    session.current=next;session.pendingServer={vehicle:next};
    if(next&&!session.ports.save(next)){
      session.current=candidate;updateVehicleView(session,{contextError:'Your vehicle could not be saved. Please allow site cookies and retry.'});return;
    }
    if(!next)session.ports.clear();
    updateVehicleView(session,{vehicle:next,contextError:next?'':'Your saved vehicle has changed. Please choose it again.'});
    session.ports.navigate(!next);
  }catch{if(session.isMounted&&session.revision===revision)updateVehicleView(session,{contextError:'Your saved vehicle could not be checked. Please retry.'});}
  finally{if(session.isMounted&&session.revision===revision)updateVehicleView(session,{retrying:false,ready:true});}
}

export function selectVehicleSession(session:VehicleSession,selection:VehicleContext,destination?:string) {
  const complete=globalVehicleContext(selection);if(!complete)return;
  const previous=session.current;session.revision++;session.current=complete;
  if(!session.ports.save(complete)){
    session.current=previous;updateVehicleView(session,{contextError:'Your vehicle could not be saved. Please allow site cookies and retry.'});return;
  }
  session.pendingServer={vehicle:complete};updateVehicleView(session,{vehicle:complete,ready:true,retrying:false,contextError:'',selectionRevision:session.view.selectionRevision+1});
  closeVehicleEditor(session);session.ports.navigate(false,destination);
}

export function clearVehicleSession(session:VehicleSession,destination?:string,restart=false) {
  session.revision++;session.pendingServer={vehicle:null};session.current=null;session.saved=null;
  updateVehicleView(session,{vehicle:null,retrying:false,contextError:'',changing:restart,editorMode:'quick',selectionSession:session.view.selectionSession+1});
  session.ports.clear();
  if(restart){session.ports.closeEditorHash();session.isHashEditor=false;}else closeVehicleEditor(session);
  session.ports.navigate(true,destination);
}
