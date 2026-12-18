import test from 'node:test';
import assert from 'node:assert/strict';
import {globalVehicleContext,isCompleteVehicleContext,isQuickVehicleContext,isCanonicalVehicleContext,sameVehicleContext,type VehicleContext,type VehicleApplication} from '../src/domain/vehicle';
import {finderVehicleContext,deriveFinderSelection,type FinderCatalogue,type FinderSelection} from '../src/domain/vehicle-finder';
import {groupFriendlyApplications,coverageStatus} from '../src/domain/fitment';

const make='mk_'+'a'.repeat(20),model='md_'+'b'.repeat(20);
const app=(digit:string,change:Partial<VehicleApplication>={}):VehicleApplication=>({id:'ap_'+digit.repeat(20),seriesId:digit,seriesName:'FK'+digit,
  powertrainId:digit,engine:'1.8L Petrol — R18Z'+digit,displayEngine:'1.8L Petrol',variantId:'hatch',variantName:'Hatchback FWD',
  bodyStyle:'Hatchback',driveType:'FWD',vehicleClass:'Passenger',...change});
const first=app('1'),second=app('2'),applications=[first,second];
const groups=groupFriendlyApplications(applications);
const catalogue:FinderCatalogue={makes:[{id:make,name:'HONDA'}],models:[{id:model,name:'CIVIC',modelIds:[model],aliases:[]}],years:[2015],applications,groups};
const selection:FinderSelection={makeId:make,modelId:model,year:'2015',groupId:groups[0]?.id??'',series:'',engine:'',variant:'',code:''};
const quick=():VehicleContext=>{
  const result=finderVehicleContext(catalogue,selection,applications);assert.ok(result);return result;
};

test('quick search selects a simplified version without inventing a first application or requiring professional fields',()=>{
  const options=deriveFinderSelection(catalogue,selection,null,false);
  assert.equal(options.selectedMembers.length,2);
  const vehicle=quick();assert.equal(vehicle.applicationId,undefined);assert.equal(vehicle.generationId,undefined);
  assert.equal(vehicle.engine,undefined);assert.equal(vehicle.chassis,undefined);assert.equal(vehicle.variantName,'Hatchback FWD');
  assert.equal(vehicle.variantGroup,groups[0]?.id);assert.deepEqual(vehicle.applicationIds,applications.map(app=>app.id));
  assert.equal(isCompleteVehicleContext(vehicle),false);assert.equal(isQuickVehicleContext(vehicle),true);
  assert.equal(isCanonicalVehicleContext(vehicle),true);assert.deepEqual(globalVehicleContext(vehicle),vehicle);
});

test('quick snapshots cannot be empty, contradictory, duplicated, unscoped or legacy identities',()=>{
  const vehicle=quick();
  for(const change of [{applicationIds:[]},{applicationIds:undefined},{applicationIds:[applications[0]?.id,applications[0]?.id]},
    {variantGroup:undefined},{applicationId:applications[0]?.id},{year:'bad'}])assert.equal(globalVehicleContext({...vehicle,...change}),null);
  assert.equal(isCanonicalVehicleContext({...vehicle,applicationIds:['legacy']}),false);
  assert.equal(globalVehicleContext({...vehicle,applicationIds:Array.from({length:501},(_,i)=>String(i))}),null);
});

test('different quick groups and membership sets cannot reuse stale product compatibility',()=>{
  const vehicle=quick();
  assert.equal(sameVehicleContext(vehicle,{...vehicle,applicationIds:[...applications].reverse().map(app=>app.id)}),true);
  assert.equal(sameVehicleContext(vehicle,{...vehicle,variantGroup:'another-group'}),false);
  assert.equal(sameVehicleContext(vehicle,{...vehicle,applicationIds:[first.id]}),false);
  assert.equal(sameVehicleContext(vehicle,{...vehicle,applicationId:first.id,applicationIds:[first.id]}),false);
  assert.equal(sameVehicleContext(vehicle,{...vehicle,year:'2014'}),false);
});

test('finder rejects cross-version members and rebuilds details from published application records',()=>{
  const other=app('3',{bodyStyle:'Sedan'}),data={...catalogue,applications:[...applications,other],groups:groupFriendlyApplications([...applications,other])};
  assert.equal(finderVehicleContext(data,selection,[first,other]),null);
  assert.equal(finderVehicleContext(catalogue,{...selection,groupId:'forged'},applications),null);
  assert.equal(finderVehicleContext(catalogue,selection,[first,first]),null);
  const result=finderVehicleContext(catalogue,selection,[app('1',{engine:'Untrusted engine'}),second]);
  assert.equal(result?.engine,undefined);assert.deepEqual(result?.applicationIds,quick().applicationIds);
});

test('a product must cover every quick candidate before it is a confirmed fit',()=>{
  const ids=quick().applicationIds??[];
  assert.equal(coverageStatus(ids,[first.id]),'conditional');
  assert.equal(coverageStatus(ids,ids),'fits');assert.equal(coverageStatus(ids,[]),'not-listed');
});
