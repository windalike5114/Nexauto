import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const cli='C:/Users/Sanli/AppData/Local/npm-cache/_npx/46dba4b4f8747427/node_modules/vercel/dist/index.js';
const project='prj_XhtfDnaj0DtWZBmWnM1BlzqFcKgz',team='team_QfLZmgxpE1WfMPq3qxg7vjxL';
const proof=fs.readFileSync('outputs/b3-security-20261028/private/cloudflare-origin-proof.txt','utf8').trim();assert.match(proof,/^[a-f0-9]{64}$/);
function api(route,method='GET',body){
  const p=spawnSync(process.execPath,[cli,'api',route,'--method',method,'--raw',...(body?['--input','-']:[])],{input:body?JSON.stringify(body):undefined,encoding:'utf8',windowsHide:true,timeout:30000,maxBuffer:4*1024*1024});
  if(p.status!==0){const safe=p.stderr.replaceAll(proof,'[REDACTED]').replace(/[a-f0-9]{64}/gi,'[REDACTED]').slice(0,1800);throw Error(`Vercel configuration ${method} failed: ${safe}`);}
  return JSON.parse(p.stdout);
}
const route=`/v10/projects/${project}/env?teamId=${team}`;
const selected=['CLOUDFLARE_ORIGIN_SECRET','CLOUDFLARE_ORIGIN_ENFORCE'];
const before=api(route).envs.filter(row=>selected.includes(row.key)).map(row=>({key:row.key,type:row.type,target:row.target}));
if(process.argv.includes('--inspect')){console.log(JSON.stringify({selectedVariables:before}));process.exit(0);}
for(const variable of [
  {key:selected[1],value:'1',type:'plain',target:['production'],comment:'Require the configured Cloudflare proof on formal application origins.'},
  {key:selected[0],value:proof,type:'sensitive',target:['production'],comment:'NexAuto Cloudflare production origin proof. Server/middleware only.'}
]){
  const result=api(route+'&upsert=true','POST',variable);
  if(result.error || result.failed?.length)throw Error('Origin configuration update incomplete; response suppressed');
}
const after=api(route).envs.filter(row=>selected.includes(row.key)&&row.target?.includes('production')).map(row=>({key:row.key,type:row.type,target:row.target}));
assert.equal(after.length,2);assert.ok(after.some(row=>row.key===selected[0]&&row.type==='sensitive'));assert.ok(after.every(row=>row.target.length===1&&row.target[0]==='production'));
const report={checkedAt:new Date().toISOString(),before,after,proofSha256:createHash('sha256').update(proof).digest('hex'),secretValuesRetained:false,effectiveOnNewDeploymentsOnly:true};
fs.writeFileSync('outputs/b3-security-20261028/origin-vercel-env.json',JSON.stringify(report,null,2));console.log(JSON.stringify({configured:after,secretValueLogged:false}));
