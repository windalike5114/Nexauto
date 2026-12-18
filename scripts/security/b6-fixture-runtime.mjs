import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawn,spawnSync } from 'node:child_process';
const out='outputs/b6-vehicle-context-20261028',directory=process.argv[2]?.endsWith('-cold')?'.next-b6-cold':'.next-b6-fixture';
const env={...process.env,NEXAUTO_BUILD_DIR:directory,NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:55439',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'synthetic-public-key',
  SUPABASE_SERVICE_ROLE_KEY:'synthetic-service-key-for-local-b6-fixture-000000',FITMENT_QUOTA_SECRET:'synthetic-quota-key-for-local-b6-fixture-000000',STRIPE_SECRET_KEY:'',RESEND_API_KEY:'',VERCEL_ENV:'development',VERCEL:'1'};
assert.ok(path.resolve(directory).startsWith(path.resolve()+path.sep));
if(process.argv[2]?.startsWith('build')){
  const before=fs.readFileSync('tsconfig.json','utf8');fs.writeFileSync(`${out}/tsconfig-before-fixture.json`,before);
  const log=fs.openSync(`${out}/fixture-build.log`,'w');let result;
  try{result=spawnSync(process.execPath,['node_modules/next/dist/bin/next','build'],{env,windowsHide:true,stdio:['ignore',log,log],timeout:600000});}
  finally{
    fs.closeSync(log);
    const after=JSON.parse(fs.readFileSync('tsconfig.json','utf8')),original=JSON.parse(before);
    after.include=after.include.filter(value=>value!==`${directory}/types/**/*.ts`);
    assert.deepEqual(after,original,'Build changed more than its known generated type include; inspect before restoring');
    fs.writeFileSync('tsconfig.json',before);
  }
  console.log(JSON.stringify({fixtureBuildExit:result.status,syntheticBackendOnly:true,tsconfigRestored:true}));process.exitCode=result.status??1;
}else if(process.argv[2]?.startsWith('start')){
  const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','3106'],{env,windowsHide:true,stdio:'inherit'});
  fs.writeFileSync(`${out}/preview-process.json`,JSON.stringify({pid:process.pid,childPid:child.pid,origin:'http://127.0.0.1:3106',buildDirectory:directory,syntheticOnly:true},null,2));
  child.on('exit',code=>{process.exitCode=code??0;});process.on('SIGINT',()=>child.kill());process.on('SIGTERM',()=>child.kill());
}else throw new Error('Choose build or start');
