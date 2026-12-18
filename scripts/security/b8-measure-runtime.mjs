import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawn,spawnSync } from 'node:child_process';
const label=process.argv[3];assert.ok(['before','after'].includes(label));
const out='outputs/b8-catalogue-20261028',directory=`.next-b8-${label}`;fs.mkdirSync(out,{recursive:true});
const env={...process.env,NEXAUTO_BUILD_DIR:directory,VERCEL_ENV:'development',VERCEL:'1',STRIPE_SECRET_KEY:'',RESEND_API_KEY:'',NEXAUTO_MEASURE_DIR:path.resolve(`${out}/measurement-${label}`)};
if(process.argv[2]==='build'){
  const before=fs.readFileSync('tsconfig.json','utf8');fs.writeFileSync(`${out}/tsconfig-before-${label}.json`,before);const fd=fs.openSync(`${out}/build-${label}.log`,'w');let result;
  try{result=spawnSync(process.execPath,['node_modules/next/dist/bin/next','build'],{env,windowsHide:true,stdio:['ignore',fd,fd],timeout:600000});}
  finally{fs.closeSync(fd);const updated=JSON.parse(fs.readFileSync('tsconfig.json','utf8'));updated.include=updated.include.filter(value=>value!==`${directory}/types/**/*.ts`);
    assert.deepEqual(updated,JSON.parse(before));fs.writeFileSync('tsconfig.json',before);}
  console.log(JSON.stringify({phase:label,buildExit:result.status,tsconfigRestored:true}));process.exitCode=result.status??1;
}else if(process.argv[2]==='start'){
  const child=spawn(process.execPath,['--env-file=.env.local','--import','./scripts/security/b8-measure-import.mjs','node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','3110'],{env,windowsHide:true,stdio:'inherit'});
  fs.writeFileSync(`${out}/preview-${label}.json`,JSON.stringify({pid:process.pid,childPid:child.pid,directory,origin:'http://127.0.0.1:3110',phase:label},null,2));
  child.on('exit',code=>{process.exitCode=code??0;});process.on('SIGINT',()=>child.kill());process.on('SIGTERM',()=>child.kill());
}else throw Error('Choose build or start');
