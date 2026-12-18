'use client';
import { useMemo } from 'react';
import type { VehicleContext } from '@/src/domain/vehicle';
import {deriveFinderSelection,finderVehicleContext,constrainFinderCatalogue,canSubmitFinderChoice,type FinderMode,type FinderIntent} from '@/src/domain/vehicle-finder';
import { useFinderCatalogue } from './use-catalogue';
import { useFinderSelection } from './use-selection';

export function useVehicleFinder(initial: VehicleContext | null,onSelect: (context: VehicleContext) => void,initialMode:FinderMode,requireExact:boolean,intent:FinderIntent) {
  const state = useFinderSelection(initial,initialMode,requireExact,intent),{selection,isDetailed,access,anchor} = state;
  const data = useFinderCatalogue(selection.makeId,selection.modelId,selection.year);
  const catalogue=useMemo(()=>constrainFinderCatalogue(data.catalogue,anchor,access),[data.catalogue,anchor,access]);
  const options = useMemo(() => deriveFinderSelection(catalogue,selection,anchor,isDetailed),[catalogue,selection,anchor,isDetailed]);
  const canSubmit=Boolean(options.selectedMembers.length&&options.model&&!data.isBusy&&(!isDetailed||options.selectedMembers.length===1)
    &&canSubmitFinderChoice(access,anchor,selection,options.selectedMembers));
  function changeMode(value:FinderMode){
    if(value===state.mode)return;
    const context=value==='professional'&&access==='open'&&canSubmit
      ?finderVehicleContext(catalogue,selection,options.selectedMembers):null;
    if(context)state.startRefinement(context);
    else state.switchMode(value);
  }
  function submit() {
    if(!canSubmit)return;
    const context = finderVehicleContext(catalogue,selection,options.selectedMembers);
    if (context) onSelect(context);
  }
  return {...state,...data,catalogue,options,canSubmit,changeMode,submit};
}
export type VehicleFinderState = ReturnType<typeof useVehicleFinder>;
