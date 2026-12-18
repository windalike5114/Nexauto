import fs from 'node:fs';
import { createServer } from 'node:http';
const out='outputs/b6-vehicle-context-20261028';
const controlPath=`${out}/fixture-control.json`;
const toyota='mk_'+'1'.repeat(20),honda='mk_'+'2'.repeat(20);
const vitz='md_'+'a'.repeat(20),yaris='md_'+'b'.repeat(20),civic='md_'+'c'.repeat(20);
const stats={databaseReads:0,fixtureQuotaCalls:0,blockedWrites:0,delayedResponses:0,injectedFailures:0};
const control=()=>JSON.parse(fs.readFileSync(controlPath,'utf8'));
const record=()=>fs.writeFileSync(`${out}/fixture-stats.json`,JSON.stringify({at:new Date().toISOString(),...stats,syntheticOnly:true},null,2));
const send=(res,data,status=200,extra={})=>{res.writeHead(status,{'Content-Type':'application/json',...extra});res.end(JSON.stringify(data));};
const models=[{model_id:vitz,name:'VITZ',make_id:toyota},{model_id:yaris,name:'YARIS',make_id:toyota},{model_id:civic,name:'CIVIC',make_id:honda}];
function application(id,modelId,makeId,year,engine,rawEngine,engineId,series,body){return {year,application:{
  application_id:'ap_'+id.repeat(20),model_id:modelId,model:{make_id:makeId,status:'active',make:{status:'active'}},
  series:{series_id:'series-'+series,display_name:series,status:'active'},
  powertrain:{powertrain_id:'engine-'+engineId,raw_name:rawEngine,display_name:engine,short_display_name:engine.split(' 4-cyl')[0]},
  variant:{variant_id:'variant-'+body,display_name:body+' FWD',body_style:body,drive_type:'FWD',vehicle_class:'Passenger'},
}};}
const applications=[application('1',vitz,toyota,2017,'1.5L Petrol/Electric 4-cyl — LEB','1.5L LEB-H1,LEB DOHC 16v Petrol/Electric Hybrid 4cyl','hyb-a','NHP10','Hatchback'),
  application('2',vitz,toyota,2017,'1.5L Petrol/Electric 4-cyl — LEB','1.5L LEB DOHC 16v Petrol/Electric Hybrid 4cyl','hyb-b','NHP10','Hatchback'),
  application('3',yaris,toyota,2018,'1.5L Petrol 4-cyl — NZ','1.5L NZ DOHC 16v Petrol 4cyl','nz','NCP130','Hatchback'),
  application('4',civic,honda,2015,'1.8L Petrol 4-cyl — R18Z4','1.8L R18Z4 DOHC 16v Petrol 4cyl','r18','FK2','Hatchback')];
const wiper={id:'00000000-0000-4000-8000-000000000006',sku:'WPFP1826',slug:'front-18-26',name:'Synthetic front pair',set_type:'front_pair',driver_length_in:26,passenger_length_in:18,rear_length_in:null,price:59.99,compare_at_price:null,active:true,visibility_status:'public',content_status:'approved',commerce_status:'active',checkout_enabled:true};
const backend=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1:55439');
  if(req.method==='POST'&&url.pathname==='/rest/v1/rpc/consume_fitment_quota'){
    stats.fixtureQuotaCalls++;record();return send(res,{allowed:true,reason:null,request_limit:90,remaining:89,reset_after:60,retry_after:1,vehicle_limit:24,vehicle_remaining:23,daily_vehicle_limit:80,daily_vehicle_remaining:79});
  }
  if(req.method!=='GET'){stats.blockedWrites++;record();return send(res,{message:'Synthetic backend denies business writes'},405);}
  stats.databaseReads++;record();if(control().failDatabaseReads){stats.injectedFailures++;record();return send(res,{message:'Synthetic catalogue outage'},503);}
  const table=url.pathname.split('/').at(-1),params=url.searchParams;
  if(table==='vehicle_catalog_makes')return send(res,[{make_id:toyota,name:'TOYOTA'},{make_id:honda,name:'HONDA'}]);
  if(table==='vehicle_catalog_models')return send(res,models.filter(row=>'eq.'+row.make_id===params.get('make_id')).map(row=>({...row,make:{name:row.make_id===toyota?'TOYOTA':'HONDA'}})));
  if(table==='vehicle_catalog_model_years')return send(res,applications.filter(row=>params.get('model_id')?.includes(row.application.model_id)).map(row=>({model_year:row.year})));
  if(table==='vehicle_catalog_application_years')return send(res,applications.filter(row=>params.get('application.model_id')?.includes(row.application.model_id)&&'eq.'+row.year===params.get('model_year')).map(row=>({application:row.application})));
  if(table==='wiper_sets')return send(res,String(req.headers.accept).includes('vnd.pgrst.object')?wiper:[wiper]);
  if(['vehicle_catalog_wiper_fitments','vehicle_catalog_product_fitments','products','product_variants','wiper_rear_addons','coupons'].includes(table))return send(res,[]);
  if(url.pathname.startsWith('/auth/v1/'))return send(res,{message:'Synthetic session absent'},401);
  return send(res,[]);
});
const proxy=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1:3107'),mode=control();
  if(url.pathname==='/api/vehicles/catalog'&&url.searchParams.get('makeId')===honda&&mode.failHondaModelsOnce){
    mode.failHondaModelsOnce=false;fs.writeFileSync(controlPath,JSON.stringify(mode));stats.injectedFailures++;record();return send(res,{error:'Synthetic retryable lookup failure'},503,{'Retry-After':'1'});
  }
  try{
    const body=[];for await(const chunk of req)body.push(chunk);
    const headers={...req.headers,host:'127.0.0.1:3106'};delete headers['content-length'];delete headers['connection'];
    const response=await fetch('http://127.0.0.1:3106'+req.url,{method:req.method,headers,...(!['GET','HEAD'].includes(req.method)?{body:Buffer.concat(body)}:{}),redirect:'manual'});
    const bytes=Buffer.from(await response.arrayBuffer());
    if(url.pathname==='/api/vehicles/catalog'&&url.searchParams.get('makeId')===toyota&&mode.delayToyotaModelsMs){stats.delayedResponses++;record();await new Promise(resolve=>setTimeout(resolve,mode.delayToyotaModelsMs));}
    const responseHeaders=Object.fromEntries(response.headers);delete responseHeaders['content-encoding'];delete responseHeaders['content-length'];delete responseHeaders['transfer-encoding'];
    const cookies=response.headers.getSetCookie();if(cookies.length)responseHeaders['set-cookie']=cookies;
    res.writeHead(response.status,responseHeaders);res.end(bytes);
  }catch{send(res,{error:'Synthetic preview unavailable'},502);}
});
if(!fs.existsSync(controlPath))fs.writeFileSync(controlPath,JSON.stringify({delayToyotaModelsMs:0,failHondaModelsOnce:false,failDatabaseReads:false}));
backend.listen(55439,'127.0.0.1');proxy.listen(3107,'127.0.0.1');record();
fs.writeFileSync(`${out}/fixture-runtime.json`,JSON.stringify({pid:process.pid,backend:'http://127.0.0.1:55439',browser:'http://127.0.0.1:3107',upstream:'http://127.0.0.1:3106',syntheticOnly:true},null,2));
console.log('B6 synthetic catalogue and fault proxy listening on loopback only');
const close=()=>{backend.close();proxy.close();};process.on('SIGINT',close);process.on('SIGTERM',close);
