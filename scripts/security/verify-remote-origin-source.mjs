import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
const dir='outputs/b3-security-20261028',id=process.argv[2];assert.match(id??'',/^dpl_[A-Za-z0-9]+$/);
const cli='C:/Users/Sanli/AppData/Local/npm-cache/_npx/46dba4b4f8747427/node_modules/vercel/dist/index.js';
const result=spawnSync(process.execPath,[cli,'api',`/v6/deployments/${id}/files?teamId=team_QfLZmgxpE1WfMPq3qxg7vjxL`,'--raw'],{encoding:'utf8',windowsHide:true,timeout:30000,maxBuffer:8*1024*1024});assert.equal(result.status,0);
const tree=JSON.parse(result.stdout),source=tree.find(row=>row.name==='src');assert.ok(source);
const files=new Map();function collect(rows,prefix=''){for(const row of rows){if(row.type==='directory')collect(row.children??[],prefix+row.name+'/');else files.set(prefix+row.name,row.uid);}}collect(source.children??[]);
const manifest=JSON.parse(fs.readFileSync(`${dir}/origin-candidate/isolated-manifest.json`,'utf8'));
const expected=new Set(manifest.files.map(row=>row.path));assert.equal(files.size,expected.size);
assert.equal(expected.size,826);assert.ok(expected.has('middleware.ts'));assert.ok(expected.has('eslint.config.mjs'));
for(const row of manifest.files){const bytes=fs.readFileSync(`${manifest.isolatedSource}/${row.path}`);assert.equal(createHash('sha256').update(bytes).digest('hex'),row.sha256,row.path);assert.equal(files.get(row.path),createHash('sha1').update(bytes).digest('hex'),`Remote source differs: ${row.path}`);}
for(const name of files.keys())assert.ok(expected.has(name),'Unexpected remote source file');
assert.ok(!files.has('src/domain/checkout/index.ts'));assert.ok(!files.has('src/infrastructure/di/checkout.ts'));assert.ok(!files.has('src/infrastructure/di/checkout/index.ts'));
const report={checkedAt:new Date().toISOString(),deployment:id,remoteFiles:files.size,allRemoteSourceHashesMatch:true,b4Included:false,checkoutRouteUid:files.get('app/api/checkout/route.ts'),uploadRoot:manifest.isolatedSource};
fs.writeFileSync(`${dir}/origin-remote-source-attestation.json`,JSON.stringify(report,null,2));console.log(JSON.stringify(report));
