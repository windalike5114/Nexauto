import fs from 'node:fs';
import assert from 'node:assert/strict';
const origin='http://127.0.0.1:3110',out='outputs/b8-catalogue-20261028';
const privateFields=/"(?:searchIndex|searchReferences|searchRank|productId|variantId|matchedApplicationIds)"\s*:/;
function pages(text,rsc,predicate=value=>value.pageSize===24&&Array.isArray(value.items)&&typeof value.filterKey==='string'){
  const flights=rsc?[text]:[...text.matchAll(/self\.__next_f\.push\((\[.*?\])\)/g)].flatMap(match=>{try{const row=JSON.parse(match[1]);return typeof row[1]==='string'?[row[1]]:[];}catch{return [];}});
  const found=[];
  function visit(value){if(!value||typeof value!=='object')return;if(predicate(value))found.push(value);for(const child of Object.values(value))visit(child);}
  for(const flight of flights)for(const line of flight.split('\n')){const body=line.slice(line.indexOf(':')+1);if(!body.startsWith('[')&&!body.startsWith('{'))continue;try{visit(JSON.parse(body));}catch{/* Non-JSON Flight records have no initial page. */}}
  return found;
}
const rows=[];let cookie='';
for(const rsc of [false,true]){
  const response=await fetch(origin+'/shop',{headers:{...(cookie?{Cookie:cookie}:{}),...(rsc?{RSC:'1'}:{})},signal:AbortSignal.timeout(30000)});
  assert.equal(response.status,200);if(!cookie)cookie=response.headers.getSetCookie().map(value=>value.split(';')[0]).join('; ');
  const text=await response.text(),initial=pages(text,rsc);assert.ok(initial.length>0,'initial page present in Flight');
  for(const page of initial){assert.equal(page.items.length,24);assert.equal(page.total,494);assert.ok(!privateFields.test(JSON.stringify(page)));assert.equal(page.items.at(-1).sku,'NBL5024');}
  rows.push({transport:rsc?'RSC':'HTML embedded Flight',status:response.status,bytes:Buffer.byteLength(text),initialPages:initial.length,maxItems:24,hiddenSearchDocuments:false,hiddenProductIdentities:false});
}
const vehicle=JSON.parse(fs.readFileSync(`${out}/vehicle-fixture.json`,'utf8'));
const selectedCookie=cookie+`; nexauto_vehicle_context_v3=${encodeURIComponent(JSON.stringify(vehicle))}`;
const identity=new URLSearchParams({makeId:vehicle.makeId,modelId:vehicle.modelId});
const result=await fetch(origin+'/api/catalogue/page?'+identity,{method:'POST',headers:{Cookie:selectedCookie,'Content-Type':'application/json'},body:JSON.stringify({query:'NBP1200'}),signal:AbortSignal.timeout(30000)});
assert.equal(result.status,200);const catalogue=await result.json();assert.equal(catalogue.items.length,1);assert.notEqual(catalogue.items[0].status,'unavailable');
const detail=await fetch(origin+'/brake-pads/NBP1200',{headers:{Cookie:selectedCookie},signal:AbortSignal.timeout(30000)});
assert.equal(detail.status,200);const decisions=pages(await detail.text(),false,value=>value.vehicle&&typeof value.vehicleFitmentStatus==='string');
assert.ok(decisions.length>0);assert.ok(decisions.every(value=>value.vehicleFitmentStatus===catalogue.items[0].status));
rows.push({transport:'Selected vehicle catalogue → single product detail',status:detail.status,decisions:decisions.length,consistentFitment:true});
fs.writeFileSync(`${out}/response-boundary.json`,JSON.stringify({at:new Date().toISOString(),rows,passed:true},null,2));console.log(JSON.stringify({passed:true,rows}));
