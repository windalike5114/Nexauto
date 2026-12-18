'use client';
import {useEffect,useRef,useState} from 'react';
import {mutateAccountVehicle,restoreAccountVehicle,type AccountVehicle} from '@/src/interface/account';
import type {VehicleContext} from '@/src/domain/vehicle';
import {useVehicleContext} from '../vehicle-context';

export function useGarageActions(userId:string,refresh:()=>Promise<void>,message:(value:string)=>void){
  const [pending,setPending]=useState({userId:'',id:''}),revision=useRef(0);
  const {selectVehicle}=useVehicleContext();
  useEffect(()=>{const tracker=revision;tracker.current++;return()=>{tracker.current++;};},[userId]);
  async function mutate(command:Parameters<typeof mutateAccountVehicle>[0]){
    const current=++revision.current,id=command.action==='save'?'new':command.id;
    setPending({userId,id});message('');
    try{
      const result=await mutateAccountVehicle(command,{userId});
      if(current!==revision.current)return;
      if(!result.ok){message(result.error.message);return;}
      await refresh();
      if(current===revision.current)message(command.action==='save'?'Vehicle saved to your garage.':command.action==='delete'?'Vehicle removed.':'Default vehicle updated.');
    }finally{if(current===revision.current)setPending({userId,id:''});}
  }
  async function findWipers(vehicle:AccountVehicle){
    const current=++revision.current;setPending({userId,id:vehicle.id});message('');
    try{
      const result=await restoreAccountVehicle(vehicle);
      if(current!==revision.current)return;
      if(!result.ok){message('Please confirm this vehicle using Change vehicle.');return;}
      selectVehicle(result.value,'/parts?category=wipers');
    }finally{if(current===revision.current)setPending({userId,id:''});}
  }
  return {busyId:pending.userId===userId?pending.id:'',findWipers,save:(vehicle:VehicleContext)=>mutate({action:'save',vehicle}),
    setDefault:(id:string)=>mutate({action:'default',id}),remove:(id:string)=>mutate({action:'delete',id})};
}
export type GarageActions=ReturnType<typeof useGarageActions>;
