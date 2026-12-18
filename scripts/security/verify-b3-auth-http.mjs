import fs from 'node:fs';
import {randomUUID,randomBytes} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {createServerClient} from '@supabase/ssr';
import assert from 'node:assert/strict';
for(const line of fs.readFileSync('.env.local','utf8').split(/\r?\n/)){const m=line.match(/^([A-Z_0-9]+)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].replace(/^['"]|['"]$/g,'');}
const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY??process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,secret=process.env.SUPABASE_SERVICE_ROLE_KEY;
assert.equal(new URL(url).hostname,'vvypnuleugwxtsfsozqg.supabase.co');assert.ok(key&&secret);
const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}}),users=[],checks=[];
function success(result,label){if(result.error)throw new Error(label+' failed');return result.data;}
const report={checkedAt:new Date().toISOString(),syntheticOnly:true,emailsSent:false,ordersOrPaymentsCreated:false,checks,cleanupComplete:false};
try{
  for(const label of ['a','b']){
    const email=`b3-${randomUUID()}-${label}@example.invalid`,password=randomBytes(32).toString('base64url');
    const created=success(await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{name:'B3 synthetic '+label}}),'Synthetic auth user');assert.ok(created.user);const user={id:created.user.id,profile:randomUUID(),address:randomUUID(),vehicle:randomUUID(),client:null,cookie:''};users.push(user);
    success(await admin.from('customer_profiles').insert({id:user.profile,auth_user_id:user.id,email}),'Synthetic profile');
    success(await admin.from('customer_addresses').insert({id:user.address,customer_profile_id:user.profile,recipient_name:'B3 synthetic '+label,line1:'Synthetic fixture only',city:'Auckland'}),'Synthetic address');
    success(await admin.from('customer_vehicles').insert({id:user.vehicle,customer_profile_id:user.profile,auth_user_id:user.id,email,make_snapshot:'Synthetic',model_snapshot:label,year:2020}),'Synthetic vehicle');
    user.client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});const signed=success(await user.client.auth.signInWithPassword({email,password}),'Synthetic sign-in');assert.ok(signed.session);
    const jar=new Map();const ssr=createServerClient(url,key,{cookies:{getAll:()=>[...jar].map(([name,value])=>({name,value})),setAll:values=>values.forEach(value=>jar.set(value.name,value.value))},auth:{autoRefreshToken:false,persistSession:true}});
    success(await ssr.auth.setSession(signed.session),'Synthetic SSR session');user.cookie=[...jar].map(([name,value])=>name+'='+value).join('; ');assert.ok(user.cookie);
  }
  for(let index=0;index<2;index++){
    const own=users[index],other=users[1-index];
    for(const [table,field] of [['customer_addresses','address'],['customer_vehicles','vehicle']]){
      const data=success(await own.client.from(table).select('id').in('id',[own[field],other[field]]),'JWT RLS read');assert.deepEqual(data.map(row=>row.id),[own[field]]);checks.push({name:`JWT ${index} sees only its own ${table}`,passed:true});
    }
    for(const [path,method,status] of [['/api/account/addresses','GET',200],[`/api/account/addresses/${other.address}`,'DELETE',404],[`/api/account/vehicles?id=${other.vehicle}`,'DELETE',404],['/api/account','GET',200],['/admin','GET',200]]){
      const response=await fetch('https://nexautoparts.co.nz'+path,{method,headers:{Cookie:own.cookie},redirect:'manual',signal:AbortSignal.timeout(15000)});const body=await response.text();assert.equal(response.status,status,path);assert.ok(!body.includes(other.address)&&!body.includes(other.vehicle),'Other customer fixture leaked');if(path==='/admin')assert.match(body,/Admin access denied/);checks.push({name:`HTTP ${index} ${method} ${path.replace(other.address,':other-address').replace(other.vehicle,':other-vehicle')}`,status:response.status,passed:true});
    }
  }
}finally{
  let cleaned=true;
  for(const user of users){
    try{
      if(user.client)success(await user.client.auth.signOut({scope:'global'}),'Synthetic session revocation');
      success(await admin.from('customer_addresses').delete().eq('customer_profile_id',user.profile),'Synthetic address cleanup');
      success(await admin.from('customer_vehicles').delete().eq('customer_profile_id',user.profile),'Synthetic vehicle cleanup');
      success(await admin.from('customer_profiles').delete().eq('id',user.profile),'Synthetic profile cleanup');
      success(await admin.auth.admin.deleteUser(user.id),'Synthetic auth cleanup');
    }catch{cleaned=false;}
  }
  report.cleanupComplete=cleaned;report.passed=checks.length;fs.writeFileSync('outputs/b3-security-20261028/auth-http.json',JSON.stringify(report,null,2));
  console.log(JSON.stringify({passed:checks.length,cleanupComplete:cleaned,syntheticUsers:users.length}));assert.ok(cleaned,'Synthetic cleanup needs attention');
}
