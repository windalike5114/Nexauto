import fs from 'node:fs';
import path from 'node:path';
const directory=process.env.NEXAUTO_MEASURE_DIR;
if(directory){
  const root=path.resolve(directory);fs.mkdirSync(root,{recursive:true});
  const aggregate={startedAt:new Date().toISOString(),phases:{},active:0,maxRss:0,maxHeap:0};
  const phase=()=>{try{return JSON.parse(fs.readFileSync(path.join(root,'phase.json'),'utf8')).phase;}catch{return 'startup';}};
  function save(){const memory=process.memoryUsage();aggregate.maxRss=Math.max(aggregate.maxRss,memory.rss);aggregate.maxHeap=Math.max(aggregate.maxHeap,memory.heapUsed);
    fs.writeFileSync(path.join(root,'metrics.json'),JSON.stringify({...aggregate,at:new Date().toISOString(),rss:memory.rss,heapUsed:memory.heapUsed}));}
  const original=globalThis.fetch;
  globalThis.fetch=async function(input,options){
    const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url);
    if(url.hostname!=='vvypnuleugwxtsfsozqg.supabase.co')return original(input,options);
    const key=phase(),name=url.pathname.split('/').at(-1),method=options?.method??'GET',start=performance.now();
    const row=aggregate.phases[key]??{requests:0,readRequests:0,quotaRequests:0,networkMs:0,tables:{}};aggregate.phases[key]=row;
    row.requests++;if(method==='GET')row.readRequests++;if(name==='consume_fitment_quota')row.quotaRequests++;
    row.tables[name]=(row.tables[name]??0)+1;aggregate.active++;save();
    try{return await original(input,options);}finally{aggregate.active--;row.networkMs+=performance.now()-start;save();}
  };
  setInterval(save,1000).unref();save();
}
