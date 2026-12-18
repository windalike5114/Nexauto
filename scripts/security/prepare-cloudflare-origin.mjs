import fs from 'node:fs';
import {randomBytes,createHash} from 'node:crypto';
const dir='outputs/b3-security-20261028/private';fs.mkdirSync(dir,{recursive:true});
const file=`${dir}/cloudflare-origin-proof.txt`;
if(!fs.existsSync(file))fs.writeFileSync(file,randomBytes(32).toString('hex'),{flag:'wx'});
const proof=fs.readFileSync(file,'utf8').trim();if(!/^[a-f0-9]{64}$/.test(proof))throw Error('Invalid local origin proof; do not overwrite an existing credential');
const report={preparedAt:new Date().toISOString(),header:'x-nexauto-origin-proof',privateFile:file,sha256:createHash('sha256').update(proof).digest('hex'),cloudflareRule:'NexAuto production origin verification',hosts:['nexautoparts.co.nz','www.nexautoparts.co.nz'],platformEnforcementEnabled:false,secretValueLogged:false};
fs.writeFileSync('outputs/b3-security-20261028/origin-proof-preparation.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
