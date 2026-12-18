import test from 'node:test';
import assert from 'node:assert/strict';
import {finderAccess,canEditFinderField,applyFinderChange,constrainFinderCatalogue,canSubmitFinderChoice,
  initialFinderDraft,beginFinderRefinement,cancelFinderRefinement,changeFinderDraftMode,deriveFinderSelection,
  type FinderCatalogue,type FinderSelection,type FinderIntent} from '../src/domain/vehicle-finder';
import {groupFriendlyApplications} from '../src/domain/fitment';
import type {VehicleApplication,VehicleContext} from '../src/domain/vehicle';

const app=(id:string,change:Partial<VehicleApplication>={}):VehicleApplication=>({id,seriesId:'s-'+id,seriesName:'Series '+id,
  powertrainId:'p-'+id,engine:'2L Turbo Petrol — '+id,displayEngine:'2L Turbo Petrol',variantId:'v-'+id,
  variantName:'Hatchback FWD',bodyStyle:'Hatchback',driveType:'FWD',vehicleClass:'Passenger',...change});
const applications=[app('one'),app('two'),app('new-member'),app('hybrid',{displayEngine:'Hybrid'})];
const groups=groupFriendlyApplications(applications),group=groups.find(row=>row.applications.length===3);assert.ok(group);
const initial:VehicleContext={makeId:'make',modelId:'model',year:'2020',make:'VW',model:'Golf',
  variantGroup:group.id,applicationIds:['one','two'],versionLabel:group.name};
const selection:FinderSelection={makeId:'make',modelId:'model',year:'2020',groupId:group.id,code:'',series:'',engine:'',variant:''};
const catalogue:FinderCatalogue={makes:[{id:'make',name:'VW'}],models:[{id:'model',name:'Golf',modelIds:['model'],aliases:[]}],
  years:[2020],applications,groups};
const fields:Array<keyof FinderSelection>=['makeId','modelId','year','groupId','code','series','engine','variant'];

test('changing an existing vehicle locks every field; refinement allows only the three exact details',()=>{
  assert.equal(finderAccess(null,'change','quick'),'open');assert.equal(finderAccess(null,'refine','professional'),'open');
  assert.equal(finderAccess(initial,'browse','quick'),'open');assert.equal(finderAccess(initial,'change','quick'),'locked');
  assert.equal(finderAccess(initial,'refine','professional'),'refine');
  for(const field of fields){
    assert.equal(canEditFinderField('open',field),true);
    assert.equal(canEditFinderField('locked',field),false);
    assert.equal(applyFinderChange(selection,field,'other','locked'),selection);
    const allowed=['series','engine','variant'].includes(field);
    assert.equal(canEditFinderField('refine',field),allowed);
    if(!allowed)assert.equal(applyFinderChange(selection,field,'other','refine'),selection);
  }
});

test('frozen identity permits both modes; returning to Quick keeps it frozen and cannot commit a broader vehicle',()=>{
  const intents:FinderIntent[]=['change','refine'];
  for(const intent of intents){
    assert.equal(finderAccess(initial,intent,'quick'),'locked');
    assert.equal(finderAccess(initial,intent,'professional'),'refine');
  }
  const scoped=constrainFinderCatalogue(catalogue,initial,'locked');
  assert.deepEqual(scoped.applications.map(row=>row.id),['one','two']);
  assert.equal(canSubmitFinderChoice('locked',initial,selection,scoped.applications),false);
});

test('empty and incomplete new-vehicle drafts can switch both ways without changing fields or capturing a scope',()=>{
  const empty=initialFinderDraft(null,'quick');
  const partials=[{}, {makeId:'make'}, {makeId:'make',modelId:'model'},
    {makeId:'make',modelId:'model',year:'2020'}, {...selection,groupId:'',series:'s-one',engine:'p-one',variant:'v-one'}];
  for(const partial of partials){
    const draft={...empty,selection:{...empty.selection,...partial}};
    const professional=changeFinderDraftMode(draft,'professional');
    assert.equal(professional.mode,'professional');assert.deepEqual(professional.selection,draft.selection);
    assert.equal(professional.refinement,null);assert.equal(finderAccess(null,'browse',professional.mode),'open');
    assert.deepEqual(changeFinderDraftMode(professional,'quick'),draft);
  }
});

test('capturing a selected friendly version preserves compatible professional details from earlier mode switches',()=>{
  const draft={...initialFinderDraft(null,'quick'),selection:{...selection,series:'s-one',engine:'p-one',variant:'v-one'}};
  const refined=beginFinderRefinement(draft,initial),scoped=constrainFinderCatalogue(catalogue,initial,'refine');
  assert.equal(refined.selection.series,'s-one');assert.equal(refined.selection.engine,'p-one');assert.equal(refined.selection.variant,'v-one');
  const choice=deriveFinderSelection(scoped,refined.selection,initial,true);
  assert.deepEqual(choice.selectedMembers.map(row=>row.id),['one']);
  assert.equal(canSubmitFinderChoice('refine',initial,refined.selection,choice.selectedMembers),true);
  assert.deepEqual(cancelFinderRefinement(refined),draft);
});

test('mode toggles preserve the professional draft and original scope; explicit cancel restores the initial Quick draft',()=>{
  const original={...initialFinderDraft(null,'quick'),selection};
  const detailed=beginFinderRefinement(original,initial);
  const chosen={...detailed,selection:applyFinderChange(detailed.selection,'series','s-one','refine')};
  const quick=changeFinderDraftMode(chosen,'quick');
  assert.equal(quick.refinement?.anchor,initial);assert.equal(quick.selection.series,'s-one');
  assert.equal(changeFinderDraftMode(quick,'quick'),quick);
  assert.deepEqual(changeFinderDraftMode(quick,'professional'),chosen);
  assert.deepEqual(cancelFinderRefinement(quick),original);
  assert.deepEqual(initial.applicationIds,['one','two']);
});

test('ordinary identity changes clear dependent details and refinement changes cascade only exact fields',()=>{
  const complete={...selection,series:'s-one',engine:'p-one',variant:'v-one',code:'one'};
  const make=applyFinderChange(complete,'makeId','next','open');
  assert.equal(make.modelId,'');assert.equal(make.year,'');assert.equal(make.groupId,'');assert.equal(make.engine,'');
  assert.equal(applyFinderChange(complete,'modelId','next','open').year,'');
  assert.equal(applyFinderChange(complete,'year','2021','open').variant,'');
  assert.equal(applyFinderChange(complete,'groupId','next','open').series,'');
  assert.equal(applyFinderChange(complete,'series','s-two','refine').engine,'');
  assert.equal(applyFinderChange(complete,'engine','p-two','refine').variant,'');
  assert.equal(applyFinderChange(complete,'variant','v-two','refine').engine,'p-one');
  assert.equal(applyFinderChange(selection,'code','one','open').code,'one');
});

test('refinement stays inside the original snapshot even if the same friendly version has gained new members',()=>{
  assert.equal(constrainFinderCatalogue(catalogue,initial,'open'),catalogue);
  const scoped=constrainFinderCatalogue(catalogue,initial,'refine');
  assert.deepEqual(scoped.applications.map(row=>row.id),['one','two']);
  assert.deepEqual(scoped.groups.flatMap(row=>row.applications.map(app=>app.id)),['one','two']);
  assert.equal(deriveFinderSelection(scoped,selection,initial,true).seriesOptions.length,2);
  assert.equal(constrainFinderCatalogue(catalogue,null,'refine').applications.length,0);
  const exact={...initial,variantGroup:undefined,applicationId:'one',applicationIds:undefined};
  assert.deepEqual(constrainFinderCatalogue(catalogue,exact,'refine').applications.map(row=>row.id),['one']);
});

test('refinement submit rejects forged identity, version, code, empty or ambiguous members and scope expansion',()=>{
  const one=applications[0];assert.ok(one);
  assert.equal(canSubmitFinderChoice('locked',initial,selection,[one]),false);
  assert.equal(canSubmitFinderChoice('open',null,selection,[one]),true);
  assert.equal(canSubmitFinderChoice('open',null,selection,[]),false);
  assert.equal(canSubmitFinderChoice('refine',initial,selection,[one]),true);
  for(const change of [{makeId:'other'},{modelId:'other'},{year:'2019'},{groupId:'other'},{code:'one'}]){
    assert.equal(canSubmitFinderChoice('refine',initial,{...selection,...change},[one]),false);
  }
  for(const members of [[],applications.slice(0,2),applications.slice(2,3)]){
    assert.equal(canSubmitFinderChoice('refine',initial,selection,members),false);
  }
  assert.equal(canSubmitFinderChoice('refine',null,selection,[one]),false);
});

test('Quick to Professional captures the original draft; cancel restores it without changing the vehicle',()=>{
  const draft={...initialFinderDraft(null,'quick'),selection:{...selection,code:'ONE'}};
  const detailed=beginFinderRefinement(draft,initial);
  assert.equal(detailed.mode,'professional');assert.equal(detailed.selection.code,'');
  assert.equal(detailed.refinement?.anchor,initial);assert.equal(beginFinderRefinement(detailed,initial),detailed);
  const changed={...detailed,selection:applyFinderChange(detailed.selection,'series','s-one','refine')};
  assert.deepEqual(cancelFinderRefinement(changed),{mode:'quick',selection:draft.selection,refinement:null});
  assert.equal(cancelFinderRefinement(draft),draft);
  assert.deepEqual(initial.applicationIds,['one','two']);
  const exact=initialFinderDraft({...initial,applicationId:'one',applicationIds:['one'],variantGroup:undefined},'professional');
  assert.equal(exact.selection.groupId,'');assert.equal(initialFinderDraft(null,'quick').selection.makeId,'');
});
