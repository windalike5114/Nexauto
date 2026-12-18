import fs from 'node:fs';
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
const out='outputs/b7-inventory-20261028',directory='.next-b7-fixture';
const env={...process.env,NEXAUTO_BUILD_DIR:directory,NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:55440',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'synthetic-b7-public-key',SUPABASE_SERVICE_ROLE_KEY:'synthetic-b7-service-key-not-real-00000000',FITMENT_QUOTA_SECRET:'synthetic-b7-quota-secret-not-real-00000000',CRON_SECRET:'synthetic-b7-maintenance-secret-00000000',ADMIN_EMAILS:'admin@b7.invalid',NEXT_PUBLIC_SITE_URL:'http://127.0.0.1:3112',STRIPE_SECRET_KEY:'',STRIPE_WEBHOOK_SECRET:'',RESEND_API_KEY:'',VERCEL_ENV:'development',VERCEL:'1'};
if(process.argv[2]==='build'){
  const before=fs.readFileSync('tsconfig.json','utf8'),fd=fs.openSync(`${out}/fixture-build.log`,'w');let result;
  try{result=spawnSync(process.execPath,['node_modules/next/dist/bin/next','build'],{env,windowsHide:true,stdio:['ignore',fd,fd],timeout:600000});}
  finally{fs.closeSync(fd);const after=JSON.parse(fs.readFileSync('tsconfig.json','utf8'));after.include=after.include.filter(value=>value!==`${directory}/types/**/*.ts`);assert.deepEqual(after,JSON.parse(before));fs.writeFileSync('tsconfig.json',before);}
  console.log(JSON.stringify({buildExit:result.status,tsconfigRestored:true,syntheticOnly:true}));process.exitCode=result.status??1;
}else if(process.argv[2]==='start'){
  const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','3112'],{env,windowsHide:true,stdio:'inherit'});
  fs.writeFileSync(`${out}/browser-preview.json`,JSON.stringify({pid:process.pid,childPid:child.pid,directory,port:3112}));child.on('exit',code=>{process.exitCode=code??0;});process.on('SIGINT',()=>child.kill());
}else throw Error('Choose build or start');
