import fs from 'node:fs';
import { buildCataloguePage } from '../../src/interface/catalogue/index.ts';
import { parseCatalogueRequest } from '../../lib/storefront-page.ts';
const label=process.argv[2];if(!['before','after'].includes(label))throw Error('Choose before or after');
const rows=[];
let prepare=entry=>entry;
if(fs.existsSync('src/domain/catalogue/index.ts'))prepare=(await import('../../src/domain/catalogue/index.ts')).prepareCatalogueEntry;
for(const size of [500,5000,50000]){
  globalThis.gc?.();const heapBefore=process.memoryUsage().heapUsed,start=performance.now();
  const entries=Array.from({length:size},(_,i)=>prepare({id:String(i),sku:'SKU'+String(i).padStart(6,'0'),name:'Test product '+i,category:i%2?'brakes':'filters',price:size-i,
    image:'/item.png',href:'/item/'+i,purchasable:true,attributes:{position:[i%4?'Front':'Rear'],cross_references:['DB'+i]}}));
  const prepareMs=performance.now()-start;
  for(const input of [{},{query:'Test product',sort:'price-asc'},{category:'brakes',facets:{position:'Front'},sort:'price-desc'}]){
    const request=parseCatalogueRequest(input),times=[];let page;
    for(let run=0;run<12;run++){const started=performance.now();page=buildCataloguePage(entries,request,null);times.push(performance.now()-started);}
    times.sort((a,b)=>a-b);rows.push({size,input,prepareMs,medianMs:times[6],observedP95Ms:times[11],heapDelta:process.memoryUsage().heapUsed-heapBefore,total:page.total,items:page.items.length});
  }
}
fs.writeFileSync(`outputs/b8-catalogue-20261028/engine-${label}.json`,JSON.stringify({at:new Date().toISOString(),syntheticOnly:true,rows},null,2));
console.log(JSON.stringify(rows.map(({size,input,medianMs,total})=>({size,input,medianMs,total}))));
