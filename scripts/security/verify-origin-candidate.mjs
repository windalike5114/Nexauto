import fs from 'node:fs';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
const dir='outputs/b3-security-20261028';
const cli='C:/Users/Sanli/AppData/Local/npm-cache/_npx/46dba4b4f8747427/node_modules/vercel/dist/index.js';
const deployment=JSON.parse(fs.readFileSync(`${dir}/origin-isolated-metadata.json`,'utf8').replace(/^\uFEFF/,''));
assert.equal(deployment.readyState,'READY');
const source=JSON.parse(fs.readFileSync(`${dir}/origin-remote-source-attestation.json`,'utf8'));assert.equal(source.deployment,deployment.id);assert.equal(source.remoteFiles,826);assert.equal(source.allRemoteSourceHashesMatch,true);assert.equal(source.b4Included,false);
const metadata=spawnSync(process.execPath,[cli,'api','/v9/projects/prj_XhtfDnaj0DtWZBmWnM1BlzqFcKgz?teamId=team_QfLZmgxpE1WfMPq3qxg7vjxL','--raw'],{encoding:'utf8',windowsHide:true,timeout:30000});assert.equal(metadata.status,0);
const bypasses=Object.entries(JSON.parse(metadata.stdout).protectionBypass??{}).filter(([,value])=>value.scope==='automation-bypass');assert.equal(bypasses.length,1);
const checks=[];
for(const [path,method,status,headers] of [
  ['/cart','GET',308,{}],['/checkout','GET',308,{}],['/checkout/success?session_id=synthetic-check','GET',308,{}],
  ['/api/account','GET',403,{}],['/api/vehicles/catalog','GET',403,{'x-forwarded-host':'nexautoparts.co.nz','cf-connecting-ip':'1.1.1.1'}],
  ['/api/stripe/webhook','POST',400,{}],['/api/webhooks/resend','POST',400,{}],
  ['/api/internal/recovery/webhooks','POST',401,{}],['/api/internal/recovery/emails','POST',401,{}],['/api/internal/recovery/reconciliation','POST',401,{}]
]){
  const r=await fetch(`https://${deployment.url}${path}`,{method,redirect:'manual',signal:AbortSignal.timeout(15000),headers:{...headers,'x-vercel-protection-bypass':bypasses[0][0],'Content-Type':'application/json'},...(method==='POST'?{body:'{}'}:{})});await r.body?.cancel();
  checks.push({path,method,expected:status,status:r.status});assert.equal(r.status,status,path);
}
fs.writeFileSync(`${dir}/origin-candidate-http.json`,JSON.stringify({checkedAt:new Date().toISOString(),deployment:deployment.id,checks,passed:checks.length,secretValuesRetained:false},null,2));console.log(JSON.stringify({passed:checks.length,failed:0}));
