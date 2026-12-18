import fs from 'node:fs';
import assert from 'node:assert/strict';
let cookie='';const checks=[];
for(const [path,headers] of [['/shop',{}],['/shop',{}],['/shop',{RSC:'1','Next-Router-Prefetch':'1'}],['/shop',{Purpose:'prefetch'}],['/cart',{}],['/checkout',{}]]){
  const response=await fetch('https://nexautoparts.co.nz'+path,{headers:{...headers,...(cookie?{Cookie:cookie}:{})},redirect:'manual',signal:AbortSignal.timeout(20000)});
  const issued=response.headers.getSetCookie().find(value=>value.startsWith('__Host-nexauto_fitment='));if(issued)cookie=issued.split(';')[0];
  await response.body?.cancel();const protection=response.headers.get('x-fitment-protection'),rate=response.headers.get('ratelimit');
  checks.push({path,kind:headers.RSC?'rsc-prefetch':headers.Purpose?'prefetch':'document',status:response.status,protection,rate,cache:response.headers.get('x-vercel-cache')});
  assert.equal(response.status,200,path);if(path==='/shop'){assert.equal(protection,'shared-v1');assert.match(rate??'',/remaining=\d+/);}else assert.equal(protection,null);
}
assert.ok(cookie,'Signed browser identity must be issued before checkout');
fs.writeFileSync('outputs/b3-security-20261028/warm-page-http.json',JSON.stringify({checkedAt:new Date().toISOString(),checks,passed:checks.length,positiveQuotaRequests:4,cookieValuesRetained:false},null,2));console.log(JSON.stringify({passed:checks.length,failed:0}));
