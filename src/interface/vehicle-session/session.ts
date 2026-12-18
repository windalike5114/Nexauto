import type { VehicleBootstrap,VehicleContext } from '../../domain/vehicle';
import { initialVehicleView,updateVehicleView,closeVehicleEditor,type VehicleSession,type VehicleSessionPorts } from './session-state';
import { mountVehicleSession } from './session-lifecycle';
import { verifyVehicleSession,selectVehicleSession,clearVehicleSession } from './session-actions';

export function makeVehicleSession(bootstrap:VehicleBootstrap,ports:VehicleSessionPorts) {
  const session:VehicleSession={view:initialVehicleView(bootstrap),current:bootstrap.vehicle,revision:0,isMounted:false,isHashEditor:false,pendingServer:null,saved:bootstrap.savedVehicle,ports};
  return {mount:(value:VehicleBootstrap)=>mountVehicleSession(session,value),
    changeVehicle:()=>updateVehicleView(session,{selectionSession:session.view.selectionSession+1,changing:true,editorMode:'quick'}),
    refineVehicle:()=>updateVehicleView(session,{selectionSession:session.view.selectionSession+1,changing:true,editorMode:'professional'}),
    cancelChange:()=>closeVehicleEditor(session),
    selectVehicle:(value:VehicleContext,destination?:string)=>selectVehicleSession(session,value,destination),
    clearVehicle:(destination?:string)=>clearVehicleSession(session,destination),
    restartVehicleSelection:()=>clearVehicleSession(session,undefined,true),
    retryVehicle:()=>{const candidate=session.current??session.saved;if(candidate)void verifyVehicleSession(session,candidate);else ports.navigate();},
  };
}
