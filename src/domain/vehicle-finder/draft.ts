import type {VehicleContext} from '../vehicle';
import type {FinderMode,FinderSelection} from './types';

export type FinderDraft={selection:FinderSelection;mode:FinderMode;refinement:{anchor:VehicleContext;previous:FinderSelection}|null};
export function initialFinderDraft(initial:VehicleContext|null,mode:FinderMode):FinderDraft{
  return {mode,refinement:null,selection:{makeId:initial?.makeId??'',modelId:initial?.modelId??'',year:initial?.year??'',
    groupId:initial?.variantGroup??'',code:'',series:'',engine:'',variant:''}};
}
export function beginFinderRefinement(draft:FinderDraft,anchor:VehicleContext):FinderDraft{
  if(draft.refinement)return draft;
  return {mode:'professional',refinement:{anchor,previous:draft.selection},selection:{...draft.selection,
    groupId:anchor.variantGroup??'',code:''}};
}
export function cancelFinderRefinement(draft:FinderDraft):FinderDraft{
  return draft.refinement?{mode:'quick',selection:draft.refinement.previous,refinement:null}:draft;
}

export function changeFinderDraftMode(draft:FinderDraft,mode:FinderMode):FinderDraft{
  return draft.mode===mode?draft:{...draft,mode};
}
