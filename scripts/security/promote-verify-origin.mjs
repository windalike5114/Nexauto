import fs from 'node:fs';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
const dir='outputs/b3-security-20261028';
const cli='C:/Users/Sanli/AppData/Local/npm-cache/_npx/46dba4b4f8747427/node_modules/vercel/dist/index.js';
const team='team_QfLZmgxpE1WfMPq3qxg7vjxL',previous='dpl_EwXCs61iDrJJLw48NNWdrAiRxgmE';
const proof=fs.readFileSync(`${dir}/private/cloudflare-origin-proof.txt`,'utf8').trim();assert.match(proof,/^[a-f0-9]{64}$/);
const acceptance=JSON.parse(fs.readFileSync(`${dir}/origin-candidate-http.json`,'utf8')),candidate=acceptance.deployment;assert.match(candidate,/^dpl_[A-Za-z0-9]+$/);assert.equal(acceptance.passed,10);
assert.ok(!['dpl_62z9d2V5dfbNXBeZa4weTvMVxmGH','dpl_Di7xffFdau974CPLV2sNXZpQqrjV'].includes(candidate));
const attestation=JSON.parse(fs.readFileSync(`${dir}/origin-remote-source-attestation.json`,'utf8'));assert.equal(attestation.deployment,candidate);assert.equal(attestation.remoteFiles,826);assert.equal(attestation.allRemoteSourceHashesMatch,true);assert.equal(attestation.b4Included,false);
function api(route){const p=spawnSync(process.execPath,[cli,'api',route,'--raw'],{encoding:'utf8',windowsHide:true,timeout:30000});assert.equal(p.status,0,'Vercel metadata unavailable');return JSON.parse(p.stdout);}
function deploymentForAlias(host){const row=api(`/v4/aliases/${host}?teamId=${team}`);return row.deployment?.id??row.deploymentId;}
function promote(id){const p=spawnSync(process.execPath,[cli,'promote',id,'--scope',team,'--yes'],{encoding:'utf8',windowsHide:true,timeout:60000});assert.equal(p.status,0,'Promotion did not complete');}
function direct(path,headers={},method='GET'){
  const configuration=Object.entries(headers).map(([name,value])=>`header = "${name}: ${value}"`).join('\n');
  const p=spawnSync('curl.exe',['--silent','--show-error','--max-time','15','--connect-to','nexautoparts.co.nz:443:bccf9f6428ed5075.vercel-dns-017.com:443','--config','-','--output','NUL','--write-out','%{http_code}','--request',method,...(method==='POST'?['--header','Content-Type: application/json','--data','{}']:[]),`https://nexautoparts.co.nz${path}`],{input:configuration,encoding:'utf8',windowsHide:true,timeout:20000});assert.equal(p.status,0,'Direct-origin request failed');return Number(p.stdout.trim());
}
const report={startedAt:new Date().toISOString(),previous,candidate,checks:[],promoted:false,rolledBack:false,secretValuesRetained:false,b4Included:false};
function save(){fs.writeFileSync(`${dir}/origin-production-verification.json`,JSON.stringify(report,null,2));}
function check(name,status,expected){report.checks.push({name,status,expected});save();assert.equal(status,expected,name);}
async function ordinary(host,path,method='GET'){
  const r=await fetch(`https://${host}${path}`,{method,redirect:'manual',signal:AbortSignal.timeout(15000),...(method==='POST'?{headers:{'Content-Type':'application/json'},body:'{}'}:{})});await r.body?.cancel();return r.status;
}
for(const host of ['nexautoparts.co.nz','www.nexautoparts.co.nz'])assert.equal(deploymentForAlias(host),previous,'Production alias changed; stop before promotion');
try{
  promote(candidate);report.promoted=true;save();
  check('Cloudflare formal cart',await ordinary('nexautoparts.co.nz','/cart'),200);
  check('Cloudflare www cart',await ordinary('www.nexautoparts.co.nz','/cart'),200);
  check('Cloudflare checkout',await ordinary('nexautoparts.co.nz','/checkout'),200);
  check('B4 checkout identity endpoint is absent',await ordinary('nexautoparts.co.nz','/api/checkout'),405);
  for(const path of ['/','/cart','/checkout','/api/account'])check(`Direct origin without proof ${path}`,direct(path),403);
  check('Direct origin forged CF headers',direct('/cart',{'CF-Ray':'synthetic-proof-check','CF-Connecting-IP':'1.1.1.1','x-forwarded-host':'nexautoparts.co.nz'}),403);
  check('Direct origin wrong proof',direct('/cart',{'x-nexauto-origin-proof':'a'.repeat(64)}),403);
  check('Direct origin correct proof control',direct('/cart',{'x-nexauto-origin-proof':proof}),200);
  check('Cloudflare anonymous account keeps authentication',await ordinary('nexautoparts.co.nz','/api/account'),401);
  for(const [path,status] of [['/api/stripe/webhook',400],['/api/webhooks/resend',400],['/api/internal/recovery/webhooks',401],['/api/internal/recovery/emails',401],['/api/internal/recovery/reconciliation',401]]){
    check(`Direct callback still authenticates ${path}`,direct(path,{},'POST'),status);
  }
  for(const host of ['nexautoparts.co.nz','www.nexautoparts.co.nz'])assert.equal(deploymentForAlias(host),candidate);
  report.completedAt=new Date().toISOString();report.passed=report.checks.length;save();console.log(JSON.stringify({promoted:true,passed:report.passed,failed:0,candidate,b4Included:false}));
}catch(error){
  if(report.promoted){promote(previous);report.rolledBack=true;}
  report.failure=error instanceof assert.AssertionError?'Health assertion failed':'Deployment verification did not complete';save();throw new Error(`${report.failure}; rolledBack=${report.rolledBack}`);
}
