import type { VehicleFinderState } from './use-finder';
import { FinderSelect } from './select';
import {POPULAR_FINDER_MAKES,popularFinderModels} from '@/src/domain/vehicle-finder';

export function FinderFields({state,isCompact}: {state: VehicleFinderState;isCompact: boolean}) {
  const {selection,catalogue,options} = state;
  const makeName=catalogue.makes.find(make=>make.id===selection.makeId)?.name??'';
  const columns=isCompact?'grid-cols-2':state.isDetailed&&state.access!=='refine'?'grid-cols-2 sm:grid-cols-3':'grid-cols-2 xl:grid-cols-4';
  return <div className="mt-4 space-y-3"><div className={`grid gap-3 ${columns}`}>
    <FinderSelect label="Make" inputMode="text" value={selection.makeId} options={catalogue.makes} popularNames={POPULAR_FINDER_MAKES} popularOrder="listed" disabled={state.access!=='open'||!catalogue.makes.length} onChange={value => state.changeIdentity('makeId',value)}/>
    <FinderSelect label="Model" inputMode="text" value={options.model?.id ?? ''} options={catalogue.models} popularNames={popularFinderModels(makeName)} disabled={state.access!=='open'||!selection.makeId || state.isModelsLoading} onChange={value => state.changeIdentity('modelId',value)}/>
    <FinderSelect label="Year" inputMode="numeric" value={selection.year} sortAlphabetically={false} options={catalogue.years.map(year => ({id:String(year),name:String(year)}))} disabled={state.access!=='open'||!selection.modelId || state.isYearsLoading} onChange={value => state.changeIdentity('year',value)}/>
    {!state.isDetailed ? <FinderSelect className="col-span-2 xl:col-span-1" label="Vehicle version" value={options.groupId} options={options.groups} disabled={state.access!=='open'||!selection.year || state.isBusy} onChange={value => state.changeDetail('groupId',value)}/>:null}
    {state.access==='refine'?<FinderSelect className="col-span-2 xl:col-span-1" label="Vehicle version" value="selected"
      options={[{id:'selected',name:state.anchor?.versionLabel??state.anchor?.bodyConfiguration??'Selected vehicle version'}]}
      disabled onChange={()=>{}}/>:null}
  </div>
    {state.isDetailed?<div className="grid gap-3 border-t border-black/10 pt-4 sm:grid-cols-3"><ProfessionalFields state={state}/></div>:null}
  </div>;
}

function ProfessionalFields({state}: {state: VehicleFinderState}) {
  const {options,selection,isBusy} = state;
  return <>
    <FinderSelect label="Series" value={options.seriesId} options={options.seriesOptions} disabled={state.access==='locked'||!selection.year || isBusy} onChange={value => state.changeDetail('series',value)}/>
    <FinderSelect label="Engine" value={options.engineId} options={options.engineOptions} disabled={state.access==='locked'||!options.seriesId || isBusy} onChange={value => state.changeDetail('engine',value)}/>
    <FinderSelect label="Variant" value={options.variantId} options={options.variantOptions} disabled={state.access==='locked'||!options.engineId || isBusy} onChange={value => state.changeDetail('variant',value)}/>
  </>;
}
