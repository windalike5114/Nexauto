import fs from 'node:fs';
import assert from 'node:assert/strict';
const label=process.argv[2];assert.ok(['before','after'].includes(label));
const out='outputs/b8-catalogue-20261028',metrics=`${out}/measurement-${label}`,origin='http://127.0.0.1:3110';
fs.mkdirSync(metrics,{recursive:true});const cookies=new Map(),results=[];let identity='';
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function memory(){try{return JSON.parse(fs.readFileSync(`${metrics}/metrics.json`,'utf8'));}catch{return {};}}
async function settle(){await pause(250);for(let i=0;i<80&&memory().active;i++)await pause(250);}
async function one(name,input){
  const started=performance.now();const r=await fetch(origin+'/api/catalogue/page'+identity,{method:'POST',headers:{'Content-Type':'application/json',...(cookies.size?{Cookie:[...cookies.values()].join('; ')}:{})},body:JSON.stringify(input),signal:AbortSignal.timeout(30000)});
  const text=await r.text();assert.equal(r.status,200,`${name}: status ${r.status}`);const data=JSON.parse(text);
  for(const field of r.headers.getSetCookie()){const value=field.split(';')[0];cookies.set(value.split('=')[0],value);}
  assert.equal(data.pageSize,24);assert.ok(data.items.length<=24);assert.ok(!/"(?:productId|variantId|matchedApplicationIds)"/.test(text));
  const row={name,ms:Math.round((performance.now()-started)*100)/100,bytes:Buffer.byteLength(text),items:data.items.length,total:data.total,page:data.page,firstSkus:data.items.slice(0,3).map(item=>item.sku)};results.push(row);return data;
}
function phase(name){fs.writeFileSync(`${metrics}/phase.json`,JSON.stringify({phase:name}));}
phase('cold-snapshot');await one('cold first page',{});await settle();
phase('warm-snapshot');for(let i=0;i<8;i++)await one(`warm ${i+1}`,{page:i%3+1});await settle();
phase('search-facets');for(const [name,input]of [['canonical SKU',{query:'NBP1200'}],['formatted SKU',{query:'nbp-1200'}],['reference',{query:'DB1802'}],['formatted reference',{query:'db 1802'}],['facet',{category:'brakes',facets:{position:'Rear'},sort:'price-asc'}]])await one(name,input);await settle();
phase('concurrent-warm');await Promise.all(Array.from({length:4},(_,i)=>one(`concurrent ${i+1}`,{category:i%2?'filters':'brakes',page:i+1})));await settle();
phase('expiry');console.log(JSON.stringify({phase:label,stage:'waiting-for-30-second-snapshot-expiry'}));await pause(32000);
await one('first read after expiry',{});await settle();await one('settled after expiry',{});await settle();
const vehicle=JSON.parse(fs.readFileSync(`${out}/vehicle-fixture.json`,'utf8'));
cookies.set('vehicle',`nexauto_vehicle_context_v3=${encodeURIComponent(JSON.stringify(vehicle))}`);identity='?'+new URLSearchParams({makeId:vehicle.makeId,modelId:vehicle.modelId});
phase('vehicle-first');await one('first selected vehicle',{});await settle();
phase('vehicle-warm');for(let i=0;i<4;i++)await one(`selected vehicle ${i+1}`,{page:i%2+1});await settle();
const warm=results.filter(row=>row.name.startsWith('warm ')).map(row=>row.ms).sort((a,b)=>a-b);
const report={at:new Date().toISOString(),phase:label,scope:'Fresh application build/cache and actual read-only production catalogue; normal quota RPC consumption; instrumented localhost, not production SLO',
  scenarios:results,summary:{coldMs:results[0].ms,warmMedianMs:warm[Math.floor(warm.length/2)],warmObservedP95Ms:warm[Math.ceil(warm.length*.95)-1]},metrics:memory(),credentialOrCookieValuesLogged:false,ordersOrPaymentSessionsCreated:false};
fs.writeFileSync(`${out}/performance-${label}.json`,JSON.stringify(report,null,2));console.log(JSON.stringify({phase:label,scenarios:results.length,summary:report.summary,maxRss:report.metrics.maxRss,queries:report.metrics.phases}));
