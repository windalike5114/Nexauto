import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const cli='C:/Users/Sanli/AppData/Local/npm-cache/_npx/46dba4b4f8747427/node_modules/vercel/dist/index.js';
const project='prj_XhtfDnaj0DtWZBmWnM1BlzqFcKgz', team='team_QfLZmgxpE1WfMPq3qxg7vjxL';
const host='nexauto-1tpqrc948-windalike5104-3042s-projects.vercel.app';
function api(route,body) {
  const args=[cli,'api',`${route}?teamId=${team}`,'--raw',...(body?['--method','PATCH','--input','-']:[])];
  const result=spawnSync(process.execPath,args,{input:body?JSON.stringify(body):undefined,encoding:'utf8',windowsHide:true,timeout:30000});
  if(result.status!==0)throw Error('Vercel bypass operation failed; response deliberately suppressed');
  return JSON.parse(result.stdout);
}
async function status(secret) {
  const response=await fetch(`https://${host}/cart`,{headers:secret?{'x-vercel-protection-bypass':secret}:{},redirect:'manual',signal:AbortSignal.timeout(20000)});
  await response.body?.cancel();return response.status;
}
const before=api(`/v9/projects/${project}`);
const entries=Object.entries(before.protectionBypass??{}).filter(([,v])=>v.scope==='automation-bypass');
assert.equal(entries.length,1,'Unexpected bypass inventory; do not guess dependencies');
const [oldSecret]=entries[0];
const anonymousBefore=await status();
const oldBefore=await status(oldSecret);
assert.ok([401,302].includes(anonymousBefore),'Candidate must be protected before credential verification');
assert.equal(oldBefore,308,'Old bypass must reach application redirect before rotation');
const updated=api(`/v1/projects/${project}/protection-bypass`,{revoke:{secret:oldSecret,regenerate:true}});
const secrets=Object.entries(updated.protectionBypass??{}).filter(([,v])=>v.scope==='automation-bypass');
assert.equal(secrets.length,1);const [newSecret]=secrets[0];assert.notEqual(oldSecret,newSecret);
let oldAfter=await status(oldSecret);
for(let attempt=0;attempt<6&&oldAfter===308;attempt++){await new Promise(resolve=>setTimeout(resolve,5000));oldAfter=await status(oldSecret);}
const newAfter=await status(newSecret);
const fingerprint=value=>createHash('sha256').update(value).digest('hex');
const current=api(`/v9/projects/${project}`);
const report={checkedAt:new Date().toISOString(),rotated:true,verified:[401,302,403].includes(oldAfter)&&newAfter===308&&!current.protectionBypass?.[oldSecret],anonymousBefore,oldBefore,oldAfter,newAfter,oldFingerprint:fingerprint(oldSecret),newFingerprint:fingerprint(newSecret),secretValuesRetained:false,dependencyScope:'Project-managed automation bypass; no source or local environment consumers found. Future deployments receive the platform-managed replacement.'};
fs.writeFileSync('outputs/b3-security-20261028/bypass-rotation.json',JSON.stringify(report,null,2));
console.log(JSON.stringify(report));
assert.ok(report.verified,'Replacement recorded but old credential rejection remains unverified');
