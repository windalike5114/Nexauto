import type { VehicleContext,VehicleBootstrap } from '../../domain/vehicle';
import type { FinderMode } from '../../domain/vehicle-finder';

export type VehicleSessionView = {vehicle:VehicleContext|null;ready:boolean;changing:boolean;editorMode:FinderMode;selectionSession:number;selectionRevision:number;contextError:string;retrying:boolean};
export type VehicleSessionEvents = {sync:(value:VehicleContext|null)=>void;hash:()=>void;escape:()=>void};
export type VehicleSessionPorts = {
  save:(value:VehicleContext)=>boolean;clear:()=>void;read:()=>VehicleContext|null;
  restore:(value:VehicleContext)=>Promise<VehicleContext|null>;navigate:(clear?:boolean,destination?:string)=>void;
  editorHashMode:()=>FinderMode|null;closeEditorHash:()=>void;subscribe:(events:VehicleSessionEvents)=>()=>void;
  publish:(view:VehicleSessionView)=>void;
};
export type VehicleSession = {view:VehicleSessionView;current:VehicleContext|null;revision:number;isMounted:boolean;isHashEditor:boolean;
  pendingServer:{vehicle:VehicleContext|null}|null;saved:VehicleContext|null;ports:VehicleSessionPorts};

export function initialVehicleView(bootstrap:VehicleBootstrap):VehicleSessionView {
  return {vehicle:bootstrap.vehicle,ready:false,changing:false,editorMode:'quick',selectionSession:0,selectionRevision:0,contextError:'',retrying:false};
}
export function updateVehicleView(session:VehicleSession,change:Partial<VehicleSessionView>) {
  session.view={...session.view,...change};
  if(session.isMounted)session.ports.publish(session.view);
}
export function closeVehicleEditor(session:VehicleSession) {
  updateVehicleView(session,{changing:false});session.ports.closeEditorHash();session.isHashEditor=false;
}
