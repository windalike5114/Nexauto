import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const cli='C:/Users/Sanli/AppData/Local/npm-cache/_npx/46dba4b4f8747427/node_modules/vercel/dist/index.js';
const deployment='dpl_EwXCs61iDrJJLw48NNWdrAiRxgmE';
const project=spawnSync(process.execPath,[cli,'api','/v9/projects/prj_XhtfDnaj0DtWZBmWnM1BlzqFcKgz?teamId=team_QfLZmgxpE1WfMPq3qxg7vjxL','--raw'],{encoding:'utf8',windowsHide:true,timeout:30000});
assert.equal(project.status,0,'Unable to inspect candidate protection');
const bypasses=Object.entries(JSON.parse(project.stdout).protectionBypass??{}).filter(([,value])=>value.scope==='automation-bypass');assert.equal(bypasses.length,1);
const bypass=bypasses[0][0];
const cases=[
  ['/cart','GET',308],['/checkout','GET',308],['/checkout/success?session_id=synthetic-boundary-only','GET',308],
  ['/api/checkout','POST',403],['/api/vehicles/catalog','GET',403],
  ['/api/stripe/webhook','POST',400],['/api/webhooks/resend','POST',400],
  ['/api/internal/recovery/webhooks','POST',401],['/api/internal/recovery/emails','POST',401],['/api/internal/recovery/reconciliation','POST',401]
];
const checks=[];
for(const [path,method,status] of cases){
  const r=await fetch(`https://nexauto-1tpqrc948-windalike5104-3042s-projects.vercel.app${path}`,{method,redirect:'manual',signal:AbortSignal.timeout(15000),headers:{'x-vercel-protection-bypass':bypass,'Content-Type':'application/json'},...(method==='POST'?{body:'{}'}:{})});
  await r.body?.cancel();
  const actual=r.status,location=r.headers.get('location');checks.push({path,method,expected:status,status:actual,location});
  fs.writeFileSync('outputs/b3-security-20261028/candidate-http.json',JSON.stringify({checkedAt:new Date().toISOString(),deployment,checks},null,2));
  assert.equal(actual,status,path);
  if(status===308)assert.equal(location,`https://nexautoparts.co.nz${path}`);
}
console.log(JSON.stringify({passed:checks.length,failed:0,deployment}));
