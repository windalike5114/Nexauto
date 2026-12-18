import type {FinderSelection} from './types';
import {canEditFinderField,type FinderAccess} from './editor';

const EMPTY_DETAILS={groupId:'',code:'',series:'',engine:'',variant:''};
export function applyFinderChange(previous:FinderSelection,field:keyof FinderSelection,value:string,access:FinderAccess):FinderSelection{
  if(!canEditFinderField(access,field))return previous;
  if(field==='makeId'||field==='modelId'||field==='year'){
    return {...previous,...EMPTY_DETAILS,[field]:value,
      ...(field==='makeId'?{modelId:'',year:''}:field==='modelId'?{year:''}:{})};
  }
  return {...previous,[field]:value,
    ...(field==='groupId'?{series:'',engine:'',variant:''}:field==='series'?{engine:'',variant:''}:field==='engine'?{variant:''}:{})};
}
