'use client';
import { createContext,useCallback,useContext,useEffect,useMemo,useState,useTransition,type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import type { VehicleBootstrap } from '@/src/domain/vehicle';
import { browserVehiclePorts,initialVehicleView,makeVehicleSession,type VehicleSessionView } from '@/src/interface/vehicle-session';
import { withoutVehicleParams } from '@/src/interface/vehicle-context';
import { appRoute } from '@/src/interface/navigation';
import {trackSiteEvent} from '@/src/interface/site-analytics';

type SessionActions=Omit<ReturnType<typeof makeVehicleSession>,'mount'>;
const VehicleSessionContext=createContext<(VehicleSessionView&SessionActions&{navigating:boolean})|null>(null);
export function useVehicleContext(){
  const value=useContext(VehicleSessionContext);
  if(!value)throw new Error('VehicleContextProvider is required.');
  return value;
}

export function VehicleContextProvider({bootstrap,children}:{bootstrap:VehicleBootstrap;children:ReactNode}){
  const router=useRouter();
  const [navigating,startNavigation]=useTransition();
  const [view,setView]=useState(()=>initialVehicleView(bootstrap));
  const navigate=useCallback((clear=false,destination?:string)=>{
    const location=window.location.pathname+window.location.search+window.location.hash;
    const next=destination??withoutVehicleParams(location,clear);
    startNavigation(()=>{
      if(next===location){router.refresh();return;}
      if(destination)router.push(appRoute(next));else router.replace(appRoute(next),{scroll:false});
    });
  },[router,startNavigation]);
  const session=useMemo(()=>makeVehicleSession({status:'missing',vehicle:null,savedVehicle:null},browserVehiclePorts(navigate,setView)),[navigate]);
  useEffect(()=>session.mount(bootstrap),[session,bootstrap]);
  const selectVehicle: SessionActions['selectVehicle'] = (selection, destination) => {
    trackSiteEvent('vehicle_selected');
    return session.selectVehicle(selection,destination);
  };
  return <VehicleSessionContext.Provider value={{...view,navigating,changeVehicle:session.changeVehicle,refineVehicle:session.refineVehicle,cancelChange:session.cancelChange,
    selectVehicle,clearVehicle:session.clearVehicle,restartVehicleSelection:session.restartVehicleSelection,retryVehicle:session.retryVehicle}}>{children}</VehicleSessionContext.Provider>;
}
