import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
const cli='C:/Users/Sanli/AppData/Local/npm-cache/_npx/46dba4b4f8747427/node_modules/vercel/dist/index.js';
const p=spawnSync(process.execPath,[cli,'api','/v9/projects/prj_XhtfDnaj0DtWZBmWnM1BlzqFcKgz?teamId=team_QfLZmgxpE1WfMPq3qxg7vjxL','--raw'],{encoding:'utf8',windowsHide:true});
if(p.status!==0)throw Error('Unable to inspect bypass configuration');
const project=JSON.parse(p.stdout), entries=Object.entries(project.protectionBypass??{}).filter(([,v])=>v.scope==='automation-bypass');
const deployment=JSON.parse(fs.readFileSync('outputs/b3-security-20261028/candidate-metadata-ready.json','utf8').replace(/^\uFEFF/,''));
const old=deployment.env?.VERCEL_AUTOMATION_BYPASS_SECRET;
const report={checkedAt:new Date().toISOString(),currentBypassCount:entries.length,previousValueAvailable:typeof old==='string',valuesRetained:false};
async function probe(secret){const r=await fetch(`https://${deployment.url}/cart`,{headers:secret?{'x-vercel-protection-bypass':secret}:{},redirect:'manual',signal:AbortSignal.timeout(15000)});await r.body?.cancel();return r.status;}
report.anonymousStatus=await probe();
if(typeof old==='string'){report.oldStillConfigured=Boolean(project.protectionBypass?.[old]);report.oldStatus=await probe(old);}
if(entries.length===1){report.newStatus=await probe(entries[0][0]);report.replacementCreatedAt=entries[0][1].createdAt;}
report.verified=typeof old==='string' && !report.oldStillConfigured && report.oldStatus!==308 && report.newStatus===308;
fs.writeFileSync('outputs/b3-security-20261028/bypass-rotation.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
