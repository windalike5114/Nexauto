import test from 'node:test';
import assert from 'node:assert/strict';
import { globalVehicleContext, isCompleteVehicleContext, sameVehicleContext, vehicleContextDetails, vehicleContextLabel, type VehicleContext } from '@/src/domain/vehicle';
import { parseVehicleContext, saveVehicleContext, clearVehicleContext, vehicleContextStorageKey, readVehicleContextFromBrowser, withoutVehicleParams } from '@/src/interface/vehicle-context';
import { contactMessageWithVehicle } from '../src/domain/contact';

const civic:VehicleContext={makeId:'make',modelId:'civic',year:'2015',make:'HONDA',model:'CIVIC',applicationId:'civic-exact',applicationIds:['civic-exact'],chassis:'FK2',engine:'1.8L Petrol 4-cyl — R18Z4',variantName:'Hatchback FWD'};
const corolla:VehicleContext={...civic,modelId:'corolla',make:'TOYOTA',model:'COROLLA',year:'2017',applicationId:'corolla-exact',applicationIds:['corolla-exact'],chassis:'NZE161',engine:'1.5L Petrol 4-cyl — 1NZ-FE',variantName:'Wagon FWD'};

test('exact vehicle contexts retain their identity and unfinished selections remain invalid',()=>{
 assert.equal(isCompleteVehicleContext(civic),true);
 assert.equal(isCompleteVehicleContext({...civic,applicationId:undefined,applicationIds:undefined}),false);
 assert.equal(isCompleteVehicleContext({...civic,applicationIds:['a','b']}),false);
 assert.equal(isCompleteVehicleContext({...civic,year:'bad'}),false);
 assert.equal(globalVehicleContext({...civic,variantGroup:'old-group'})?.variantGroup,undefined);
 assert.deepEqual(globalVehicleContext({...civic,applicationIds:undefined})?.applicationIds,['civic-exact']);
});

test('replacement and clear use one slot; unfinished drafts never overwrite the active vehicle',()=>{
 const target=new EventTarget(), values=new Map<string,string>();
 const oldWindow=Object.getOwnPropertyDescriptor(globalThis,'window'),oldDocument=Object.getOwnPropertyDescriptor(globalThis,'document');
 const fakeWindow={localStorage:{getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>values.set(key,value),removeItem:(key:string)=>values.delete(key)},dispatchEvent:(event:Event)=>target.dispatchEvent(event)};
 const fakeDocument={cookie:''};
 Object.defineProperty(globalThis,'window',{value:fakeWindow,configurable:true});Object.defineProperty(globalThis,'document',{value:fakeDocument,configurable:true});
 try{
  assert.equal(saveVehicleContext(civic),true);
  const cookie=fakeDocument.cookie;
  assert.match(cookie,/Max-Age=31536000/);
  assert.match(cookie,/Path=\//);
  assert.match(cookie,/SameSite=Lax/);
  assert.equal(readVehicleContextFromBrowser()?.applicationId,civic.applicationId);
  assert.equal(saveVehicleContext({...corolla,applicationId:undefined}),false);
  assert.equal(parseVehicleContext(values.get(vehicleContextStorageKey)!)?.model,'CIVIC');assert.equal(fakeDocument.cookie,cookie);
  assert.equal(saveVehicleContext(corolla),true);assert.equal(values.size,1);
  assert.equal(parseVehicleContext(values.get(vehicleContextStorageKey)!)?.applicationId,'corolla-exact');
  clearVehicleContext();assert.equal(readVehicleContextFromBrowser(),null);assert.equal(values.size,0);assert.match(fakeDocument.cookie,/Max-Age=0/);
 }finally{
  if(oldWindow)Object.defineProperty(globalThis,'window',oldWindow);else Reflect.deleteProperty(globalThis,'window');
  if(oldDocument)Object.defineProperty(globalThis,'document',oldDocument);else Reflect.deleteProperty(globalThis,'document');
 }
});

test('old vehicle URLs can be removed without losing product filters or a product route',()=>{
 assert.equal(withoutVehicleParams('/shop?category=brakes&q=NBP&f.position=Front&makeId=old&applicationIds=old&year=2015&fit=vehicle&page=3#change-vehicle'),'/shop?category=brakes&q=NBP&f.position=Front&fit=vehicle');
 assert.equal(withoutVehicleParams('/wipers/WPFP1826?applicationId=old&make=OLD&year=2015&rearAddonId=rear',true),'/wipers/WPFP1826?rearAddonId=rear');
 assert.equal(withoutVehicleParams('/shop?fit=vehicle&category=bulbs',true),'/shop?category=bulbs');
 assert.equal(sameVehicleContext(civic,{...civic}),true);assert.equal(sameVehicleContext(civic,corolla),false);assert.equal(sameVehicleContext(civic,null),false);
});

test('enquiries use the current vehicle instead of a stale URL or client label',()=>{
 const message=contactMessageWithVehicle('Need front pads',corolla,'2015 Honda Civic');
 assert.match(message,/2017 TOYOTA COROLLA/);assert.match(message,/NZE161/);assert.match(message,/1NZ-FE/);assert.doesNotMatch(message,/CIVIC/);
 assert.equal(contactMessageWithVehicle('Help',null,'My manual vehicle'),'Vehicle: My manual vehicle\n\nHelp');
 assert.equal(contactMessageWithVehicle('Help',null),'Help');
});

test('shared vehicle summary preserves chassis, engine and variant without repeated or empty details',()=>{
 assert.equal(vehicleContextLabel(civic),'2015 HONDA CIVIC');
 assert.equal(vehicleContextDetails(civic),'FK2 · 1.8L Petrol 4-cyl — R18Z4 · Hatchback FWD');
 assert.equal(vehicleContextDetails({...civic,chassis:undefined,engine:undefined,variantName:undefined}),'');
 assert.equal(vehicleContextDetails({...civic,chassis:'Hatchback FWD',engine:undefined}),'Hatchback FWD');
 assert.equal(vehicleContextDetails({...civic,variantName:undefined,versionLabel:'Hatchback'}),'FK2 · 1.8L Petrol 4-cyl — R18Z4 · Hatchback');
});
