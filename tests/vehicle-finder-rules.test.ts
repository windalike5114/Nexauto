import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveFinderSelection,finderVehicleContext,type FinderCatalogue,type FinderSelection } from '../src/domain/vehicle-finder';
import { groupFriendlyApplications } from '../src/domain/fitment';
import type { VehicleApplication,VehicleContext } from '../src/domain/vehicle';

const app=(id:string,change:Partial<VehicleApplication>={}):VehicleApplication=>({id,seriesId:'series',seriesName:'NZE161',powertrainId:'petrol',engine:'1.5L Petrol — 1NZ-FE',variantId:'sedan',variantName:'Sedan',bodyStyle:'Sedan',driveType:'FWD',vehicleClass:'Passenger',...change});
const applications=[app('one'),app('two',{powertrainId:'hybrid',engine:'1.5L Hybrid — LEB',seriesName:'NHP10',seriesId:'hybrid-series'})];
const catalogue:FinderCatalogue={makes:[{id:'make',name:'TOYOTA'}],models:[{id:'model',name:'Corolla',aliases:[],modelIds:['model']}],years:[2017],applications,groups:groupFriendlyApplications(applications)};
const selection:FinderSelection={makeId:'make',modelId:'model',year:'2017',groupId:'',code:'',series:'',engine:'',variant:''};

test('finder never chooses an arbitrary group and exact-code search preserves configuration membership',()=>{
  assert.equal(deriveFinderSelection(catalogue,selection,null,false).selectedMembers.length,0);
  const scoped=deriveFinderSelection(catalogue,{...selection,code:'nze161'},null,false);
  assert.deepEqual(scoped.candidates.map(app=>app.id),['one']);assert.equal(scoped.selectedMembers[0]?.id,'one');
  assert.equal(deriveFinderSelection(catalogue,{...selection,code:'NZE'},null,false).groups.length,0);
  assert.equal(deriveFinderSelection(catalogue,{...selection,code:'1NZ'},null,false).candidates[0]?.id,'one');
  assert.equal(deriveFinderSelection(catalogue,{...selection,code:'ZZZ'},null,false).selectedMembers.length,0);
});

test('finder restores a saved exact member only inside the same make model and year',()=>{
  const vehicle:VehicleContext={makeId:'make',modelId:'model',year:'2017',make:'Toyota',model:'Corolla',applicationId:'one',applicationIds:['one']};
  const restored=deriveFinderSelection(catalogue,selection,vehicle,false);
  assert.equal(restored.selectedMembers[0]?.id,'one');assert.equal(restored.seriesId,'series');assert.equal(restored.engineId,'petrol');
  assert.equal(deriveFinderSelection(catalogue,selection,{...vehicle,year:'2016'},false).selectedMembers.length,0);
  const grouped={...catalogue,groups:[{id:'combined',name:'Two configurations',applications}]};
  assert.equal(deriveFinderSelection(grouped,selection,null,false).selectedMembers.length,2);
  const quick=finderVehicleContext(grouped,selection,applications);
  assert.equal(quick?.applicationId,undefined);assert.equal(quick?.variantGroup,'combined');
  assert.deepEqual(quick?.applicationIds,['one','two']);
});

test('professional finder groups identical chassis labels and requires one exact powertrain and variant',()=>{
  const rows=[app('one'),app('other',{seriesId:'duplicate-series',powertrainId:'hybrid',engine:'1.5L Hybrid',variantId:'wagon',variantName:'Wagon FWD'})];
  const data={...catalogue,applications:rows,groups:[{id:'combined',name:'Combined',applications:rows}]};
  const initial=deriveFinderSelection(data,selection,null,true);
  assert.equal(initial.seriesOptions.length,1);assert.equal(initial.engineOptions.length,2);assert.equal(initial.selectedMembers.length,0);
  const selected=deriveFinderSelection(data,{...selection,engine:'hybrid'},null,true);
  assert.equal(selected.selectedMembers[0]?.id,'other');assert.equal(selected.variantOptions[0]?.name,'Wagon FWD');
  assert.equal(deriveFinderSelection(data,{...selection,engine:'not-present'},null,true).selectedMembers.length,0);
});

test('finder creates only a valid exact vehicle, never a forged application or unlisted year',()=>{
  const exact=applications[0];assert.ok(exact);
  const result=finderVehicleContext(catalogue,selection,[exact]);
  assert.equal(result?.applicationId,'one');assert.deepEqual(result?.applicationIds,['one']);assert.equal(result?.model,'Corolla');
  assert.equal(finderVehicleContext(catalogue,{...selection,makeId:'forged'},[exact]),null);
  assert.equal(finderVehicleContext(catalogue,{...selection,modelId:'forged'},[exact]),null);
  assert.equal(finderVehicleContext(catalogue,{...selection,year:'2000'},[exact]),null);
  assert.equal(finderVehicleContext(catalogue,selection,[app('forged')]),null);
  assert.equal(finderVehicleContext(catalogue,selection,[]),null);
});
