import fs from 'node:fs';
import path from 'node:path';
import {createServer} from 'node:http';
import {spawnSync} from 'node:child_process';
const out='outputs/b7-inventory-20261028',binary=path.resolve('outputs/b3-security-20261028/runtime/pgsql/bin/psql.exe');
const args=['-X','-q','-h','127.0.0.1','-p','55437','-U','postgres','-d','nexauto_b7_checked','-v','ON_ERROR_STOP=1','-At'];
const q=value=>"'"+String(value).replaceAll("'","''")+"'",literal=value=>value===null?'null':Array.isArray(value)&&value.every(item=>typeof item==='string')?`array[${value.map(q).join(',')}]::text[]`:typeof value==='object'?q(JSON.stringify(value))+'::jsonb':q(value);
const sql=query=>{const result=spawnSync(binary,[...args,'-c',query],{windowsHide:true,encoding:'utf8',timeout:15000});if(result.status!==0)throw Error(result.stderr.match(/(?:INVENTORY|CHECKOUT)_[A-Z_]+/)?.[0]??'Synthetic query failed');return JSON.parse(result.stdout.trim()||'null');};
const connection=sql("select json_build_array(inet_server_addr(),inet_server_port(),current_database());");if(JSON.stringify(connection)!=='["127.0.0.1",55437,"nexauto_b7_checked"]')throw Error('Wrong database');
const user={id:'11111111-1111-4111-8111-111111111111',aud:'authenticated',role:'authenticated',email:'admin@b7.invalid',email_confirmed_at:new Date().toISOString(),created_at:new Date().toISOString(),app_metadata:{provider:'email',providers:['email']},user_metadata:{}};
const token=[{alg:'HS256',typ:'JWT'},{sub:user.id,aud:'authenticated',role:'authenticated',email:user.email,exp:Math.floor(Date.now()/1000)+7200},'synthetic-signature'].map(v=>Buffer.from(typeof v==='string'?v:JSON.stringify(v)).toString('base64url')).join('.');
const allowed=new Set(['adjust_inventory_unit','receive_inventory_return','fulfil_inventory_review','create_inventory_unit','configure_inventory_offer','inventory_availability','expire_inventory_holds']);
const stats={reads:0,mutations:0,blockedWrites:0};
const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1:55440');
  const send=(body,status=200)=>{res.writeHead(status,{'Content-Type':'application/json','Access-Control-Allow-Origin':'http://127.0.0.1:3112','Access-Control-Allow-Headers':String(req.headers['access-control-request-headers']??'authorization,apikey,content-type,x-client-info'),'Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Credentials':'true'});res.end(JSON.stringify(body));};
  if(req.method==='OPTIONS')return send({});
  if(url.pathname==='/auth/v1/token'&&req.method==='POST')return send({access_token:token,refresh_token:'synthetic-b7-refresh',token_type:'bearer',expires_in:7200,expires_at:Math.floor(Date.now()/1000)+7200,user});
  if(url.pathname==='/auth/v1/user')return req.headers.authorization==='Bearer '+token?send(user):send({message:'Synthetic session absent'},401);
  if(url.pathname==='/auth/v1/logout')return send({});
  try{
    const name=url.pathname.split('/').at(-1);
    if(req.method==='POST'&&url.pathname.startsWith('/rest/v1/rpc/')){
      if(name==='consume_fitment_quota')return send({allowed:true,reason:null,request_limit:90,remaining:89,reset_after:60,retry_after:1,vehicle_limit:24,vehicle_remaining:23,daily_vehicle_limit:80,daily_vehicle_remaining:79});
      if(!allowed.has(name)){stats.blockedWrites++;return send({message:'Synthetic fixture rejects this write'},405);}
      const chunks=[];for await(const chunk of req)chunks.push(chunk);const body=JSON.parse(Buffer.concat(chunks).toString());
      const result=sql(`set role service_role;select public.${name}(${Object.entries(body).map(([key,value])=>{if(!/^p_[a-z_]+$/.test(key))throw Error('Invalid argument');return key+'=>'+literal(value);}).join(',')});`);
      stats.mutations++;return send(result);
    }
    if(req.method!=='GET'){stats.blockedWrites++;return send({message:'Synthetic fixture rejects business writes'},405);}
    stats.reads++;
    if(name==='inventory_units')return send(sql("select coalesce(json_agg(x),'[]'::json) from (select unit_key,label,on_hand,reserved,revision,enabled from public.inventory_units order by unit_key limit 1000)x;"));
    if(name==='inventory_payment_reviews')return send(sql("select coalesce(json_agg(x),'[]'::json) from (select order_id,reason,created_at,resolution from public.inventory_payment_reviews where resolution is null order by created_at limit 100)x;"));
    return send([]);
  }catch(error){return send({message:error instanceof Error?error.message:'Synthetic error'},400);}
  finally{fs.writeFileSync(`${out}/browser-fixture-stats.json`,JSON.stringify({...stats,syntheticOnly:true,at:new Date().toISOString()},null,2));}
});
server.listen(55440,'127.0.0.1',()=>{fs.writeFileSync(`${out}/browser-backend.json`,JSON.stringify({pid:process.pid,syntheticOnly:true}));console.log('B7 synthetic auth and isolated PostgreSQL fixture ready on loopback 55440');});
