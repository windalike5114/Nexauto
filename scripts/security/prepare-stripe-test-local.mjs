import fs from 'node:fs';
import path from 'node:path';
import {parseEnv} from 'node:util';
import Stripe from 'stripe';

const directory=path.resolve('outputs/b4b7-stripe-test-20261029');
fs.mkdirSync(directory,{recursive:true});
const front=[14,15,16,17,18,19,20,21,22,24,26,28,30];
const zeroFront=[12,13,23,27];
const rear=[8,10,11,12,13,14,15,16];
const units=[...front.map(length=>({unitKey:`warehouse:front-blade-${length}`,position:'front',lengthIn:length,onHand:999})),
  ...zeroFront.map(length=>({unitKey:`warehouse:front-blade-${length}`,position:'front',lengthIn:length,onHand:0})),
  ...rear.map(length=>({unitKey:`warehouse:rear-blade-${length}`,position:'rear',lengthIn:length,onHand:999}))];
const write=(name,value)=>fs.writeFileSync(path.join(directory,name),JSON.stringify(value,null,2)+'\n');
write('inventory-input.json',{providedBy:'user',confirmedOn:'2026-10-29',units,
  unconfirmedFrontLengths:[],confirmedZeroFrontLengths:zeroFront,applicationScope:'local acceptance only; production remains unchanged',
  stockUnit:'individual blade; a front pair consumes two blades, rear separate',connectorRequired:false});
fs.writeFileSync(path.join(directory,'inventory-input.csv'),'position,length_in,on_hand\n'+units.map(row=>`${row.position},${row.lengthIn},${row.onHand}`).join('\n')+'\n');
const values=parseEnv(fs.readFileSync('.env.stripe-test.local','utf8').replace(/^\uFEFF/,''));
const key=values.STRIPE_SECRET_KEY??'';
if(!/^(sk|rk)_test_/.test(key))throw new Error('A test-mode Stripe key is required; live and missing keys are rejected.');
const status={checkedAt:new Date().toISOString(),testKeyPrefix:true,keyAuthenticated:false,livemode:null,
  webhookSecretConfigured:/^whsec_/.test(values.STRIPE_WEBHOOK_SECRET??''),inventoryUnits:units.length,
  productionModified:false,apiRequests:'read-only balance mode check'};
try{
  const stripe=new Stripe(key,{timeout:15000,maxNetworkRetries:0});
  const balance=await stripe.balance.retrieve();
  if(balance.livemode!==false)throw new Error('Test mode was not confirmed.');
  status.keyAuthenticated=true;status.livemode=false;
}catch(error){
  status.errorCategory=typeof error==='object'&&error!==null&&'type' in error?String(error.type):'test-preflight-unavailable';
  status.httpStatus=typeof error==='object'&&error!==null&&'statusCode' in error?Number(error.statusCode):null;
}
write('preflight.json',status);
console.log(JSON.stringify(status));
process.exitCode=status.keyAuthenticated?0:1;
