import test from 'node:test';
import assert from 'node:assert/strict';
import { makeVehicleSession,vehicleSelectionDestination,type VehicleSessionPorts,type VehicleSessionView,type VehicleSessionEvents } from '../src/interface/vehicle-session';
import type { VehicleBootstrap,VehicleContext } from '../src/domain/vehicle';
import { appRoute,isAppRoute } from '../src/interface/navigation';

const a:VehicleContext={makeId:'make',modelId:'a',year:'2017',make:'Toyota',model:'Corolla',applicationId:'a',applicationIds:['a']};
const b:VehicleContext={...a,modelId:'b',model:'Yaris',applicationId:'b',applicationIds:['b']};
const missing:VehicleBootstrap={status:'missing',vehicle:null,savedVehicle:null};
const flush=async()=>{await Promise.resolve();await Promise.resolve();};

test('home selection saves the chosen vehicle before opening shop and preserves other page destinations',()=>{
  const home=fixture();home.session.mount(missing);
  home.session.selectVehicle(a,vehicleSelectionDestination('/'));
  assert.equal(home.saved[0]?.applicationId,a.applicationId);assert.deepEqual(home.navigation,[[false,'/shop']]);
  for(const path of ['/shop','/specials','/bulbs/NBL5010']) assert.equal(vehicleSelectionDestination(path),undefined);
  const failed=fixture({save:()=>false});failed.session.mount(missing);
  failed.session.selectVehicle(a,vehicleSelectionDestination('/'));
  assert.deepEqual(failed.navigation,[]);
});
function fixture(change:Partial<VehicleSessionPorts>={},bootstrap=missing){
  const views:VehicleSessionView[]=[],saved:VehicleContext[]=[],navigation:Array<[boolean|undefined,string|undefined]>=[];
  let events:VehicleSessionEvents|undefined,clears=0,subscriptions=0;
  const ports:VehicleSessionPorts={save:value=>{saved.push(value);return true;},clear:()=>{clears++;},read:()=>null,restore:async value=>value,
    navigate:(clear,destination)=>{navigation.push([clear,destination]);},editorHashMode:()=>null,closeEditorHash:()=>{},
    subscribe:value=>{events=value;subscriptions++;return()=>{subscriptions--;};},publish:value=>views.push(value),...change};
  const session=makeVehicleSession(bootstrap,ports);
  return {session,views,saved,navigation,get events(){return events;},get clears(){return clears;},get subscriptions(){return subscriptions;}};
}

test('vehicle session saves exact selection and ignores a stale SSR snapshot after local selection',()=>{
  const f=fixture();let stop=f.session.mount(missing);
  f.session.selectVehicle(a,'/parts');assert.equal(f.views.at(-1)?.vehicle?.applicationId,'a');
  stop();stop=f.session.mount(missing);
  assert.equal(f.views.at(-1)?.vehicle?.applicationId,'a');assert.deepEqual(f.navigation,[[false,'/parts']]);
  assert.equal(f.subscriptions,1);stop();assert.equal(f.subscriptions,0);
});

test('unfinished selection and failed cookie persistence cannot replace the active vehicle',()=>{
  const f=fixture({save:()=>false},{status:'valid',vehicle:a,savedVehicle:a});f.session.mount({status:'valid',vehicle:a,savedVehicle:a});
  f.session.selectVehicle({...b,applicationId:undefined});assert.equal(f.navigation.length,0);
  f.session.selectVehicle(b);assert.equal(f.views.at(-1)?.vehicle?.applicationId,'a');assert.match(f.views.at(-1)?.contextError??'',/could not be saved/);
});

test('only a saved vehicle confirmation advances the selection revision, including a repeated vehicle',()=>{
  const f=fixture();f.session.mount(missing);
  f.session.changeVehicle();f.session.cancelChange();
  assert.equal(f.views.at(-1)?.selectionRevision,0);
  f.session.selectVehicle(a);assert.equal(f.views.at(-1)?.selectionRevision,1);
  f.session.selectVehicle(a);assert.equal(f.views.at(-1)?.selectionRevision,2);
  const failed=fixture({save:()=>false});failed.session.mount(missing);
  failed.session.selectVehicle(a);assert.equal(failed.views.at(-1)?.selectionRevision,0);
  f.session.selectVehicle({...b,applicationId:undefined});assert.equal(f.views.at(-1)?.selectionRevision,2);
});

test('late restore responses cannot overwrite a newer explicit vehicle selection',async()=>{
  let resolve:(value:VehicleContext|null)=>void=()=>{};
  const pending=new Promise<VehicleContext|null>(done=>{resolve=done;});
  const f=fixture({read:()=>a,restore:async()=>pending});f.session.mount(missing);
  assert.equal(f.views.at(-1)?.retrying,true);f.session.selectVehicle(b);resolve(a);await flush();
  assert.equal(f.views.at(-1)?.vehicle?.applicationId,'b');assert.equal(f.views.at(-1)?.retrying,false);assert.equal(f.navigation.length,1);
});

test('unavailable saved selection remains visible and retry can recover or clear invalid selection',async()=>{
  const initial:VehicleBootstrap={status:'unavailable',vehicle:null,savedVehicle:a};
  const f=fixture({restore:async()=>b},initial);f.session.mount(initial);assert.match(f.views.at(-1)?.contextError??'',/could not be checked/);
  f.session.retryVehicle();await flush();assert.equal(f.views.at(-1)?.vehicle?.applicationId,'b');assert.equal(f.views.at(-1)?.contextError,'');
  const invalid=fixture({read:()=>a,restore:async()=>null});invalid.session.mount(missing);await flush();
  assert.equal(invalid.views.at(-1)?.vehicle,null);assert.equal(invalid.clears,1);assert.deepEqual(invalid.navigation,[[true,undefined]]);
});

test('cross-tab selection, editor hash and clear preserve one active vehicle slot',async()=>{
  const f=fixture({editorHashMode:()=>'quick'});const stop=f.session.mount({status:'valid',vehicle:a,savedVehicle:a});
  assert.equal(f.views.at(-1)?.changing,true);f.events?.sync(b);await flush();assert.equal(f.views.at(-1)?.vehicle?.applicationId,'b');
  f.session.cancelChange();assert.equal(f.views.at(-1)?.changing,false);f.session.changeVehicle();assert.equal(f.views.at(-1)?.changing,true);
  f.events?.escape();assert.equal(f.views.at(-1)?.changing,false);f.session.clearVehicle();assert.equal(f.views.at(-1)?.vehicle,null);
  const count=f.views.length;stop();f.session.retryVehicle();await flush();assert.equal(f.views.length,count);
});

test('vehicle navigation validates real application routes without forced type assertions',()=>{
  for(const route of ['/','/parts?category=wipers','/shop?q=NBP','/wipers/WPFP1826?rear=12','/blog/example','/admin/orders/order'])assert.equal(appRoute(route),route);
  for(const route of ['https://evil.test','//evil.test','javascript:alert(1)','/not-a-route','/account\\evil']){assert.equal(isAppRoute(route),false);assert.equal(appRoute(route),'/shop');}
});

test('quick selections survive stale SSR and product refinement opens the exact editor without committing a draft',()=>{
  const quick={...a,applicationId:undefined,applicationIds:['one','two'],variantGroup:'version'};
  const f=fixture();let stop=f.session.mount(missing);
  f.session.selectVehicle(quick,'/parts');assert.deepEqual(f.views.at(-1)?.vehicle?.applicationIds,['one','two']);
  stop();stop=f.session.mount(missing);assert.equal(f.views.at(-1)?.vehicle?.variantGroup,'version');
  f.session.refineVehicle();assert.equal(f.views.at(-1)?.editorMode,'professional');assert.equal(f.views.at(-1)?.changing,true);
  f.session.cancelChange();assert.equal(f.views.at(-1)?.vehicle?.applicationId,undefined);
  f.session.changeVehicle();assert.equal(f.views.at(-1)?.editorMode,'quick');
  assert.deepEqual(f.saved[0]?.applicationIds,['one','two']);stop();
});

test('refinement hashes open professional selection while ordinary change hashes preserve quick search',()=>{
  const f=fixture({editorHashMode:()=>'professional'});const stop=f.session.mount(missing);
  assert.equal(f.views.at(-1)?.editorMode,'professional');assert.equal(f.views.at(-1)?.changing,true);stop();
});

test('Clear vehicle restarts an empty quick editor and rejects old restore and SSR responses',async()=>{
  let resolve:(value:VehicleContext|null)=>void=()=>{};
  const pending=new Promise<VehicleContext|null>(done=>{resolve=done;});
  const f=fixture({read:()=>a,restore:async()=>pending});let stop=f.session.mount(missing);
  f.session.refineVehicle();const previous=f.views.at(-1)?.selectionSession??0;
  f.session.restartVehicleSelection();
  assert.equal(f.views.at(-1)?.vehicle,null);assert.equal(f.views.at(-1)?.changing,true);
  assert.equal(f.views.at(-1)?.editorMode,'quick');assert.equal(f.views.at(-1)?.selectionSession,previous+1);
  resolve(a);await flush();assert.equal(f.views.at(-1)?.vehicle,null);
  stop();stop=f.session.mount({status:'valid',vehicle:a,savedVehicle:a});
  assert.equal(f.views.at(-1)?.vehicle,null);assert.equal(f.views.at(-1)?.changing,true);
  f.session.cancelChange();assert.equal(f.views.at(-1)?.changing,false);assert.equal(f.views.at(-1)?.vehicle,null);stop();
});
