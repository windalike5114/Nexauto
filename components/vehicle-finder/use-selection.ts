'use client';
import {useState} from 'react';
import {applyFinderChange,finderAccess,initialFinderDraft,beginFinderRefinement,cancelFinderRefinement,changeFinderDraftMode,
  type FinderSelection,type FinderMode,type FinderIntent} from '@/src/domain/vehicle-finder';
import type {VehicleContext} from '@/src/domain/vehicle';

export function useFinderSelection(initial:VehicleContext|null,initialMode:FinderMode,requireExact:boolean,intent:FinderIntent){
  const [draft,setDraft]=useState(()=>initialFinderDraft(initial,intent==='refine'&&initial?'professional':initialMode));
  const anchor=draft.refinement?.anchor??initial;
  const access=finderAccess(anchor,draft.refinement?'refine':intent,draft.mode);
  function change(field:keyof FinderSelection,value:string){
    setDraft(previous=>({...previous,selection:applyFinderChange(previous.selection,field,value,access)}));
  }
  function startRefinement(value:VehicleContext){
    if(access==='open')setDraft(previous=>beginFinderRefinement(previous,value));
  }
  return {selection:draft.selection,mode:draft.mode,access,anchor,isDetailed:requireExact||draft.mode==='professional',requireExact,
    isDraftRefinement:Boolean(draft.refinement),startRefinement,
    switchMode:(mode:FinderMode)=>setDraft(previous=>changeFinderDraftMode(previous,mode)),
    cancelRefinement:()=>setDraft(cancelFinderRefinement),clearDraft:()=>setDraft(initialFinderDraft(null,'quick')),
    changeIdentity:(field:'makeId'|'modelId'|'year',value:string)=>change(field,value),
    changeDetail:(field:'groupId'|'series'|'engine'|'variant'|'code',value:string)=>change(field,value)};
}
