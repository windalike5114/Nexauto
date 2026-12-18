import fs from 'node:fs';
const dir='outputs/b3-security-20261028';
const inventory=JSON.parse(fs.readFileSync(`${dir}/entrypoint-inventory.json`,'utf8'));
const official=new Set(['nexautoparts.co.nz','www.nexautoparts.co.nz']);
const hosts=[...new Set([...inventory.domains.map(row=>row.name),...inventory.aliases.map(row=>row.alias),...inventory.deployments.map(row=>row.url)])];
const rows=[];
async function one(host,path){
  try{const r=await fetch(`https://${host}${path}`,{redirect:'manual',signal:AbortSignal.timeout(12000)});await r.body?.cancel();const location=r.headers.get('location');
    const closed=[401,403,404,410].includes(r.status)||(r.status===302&&/^https:\/\/vercel.com\/sso-api/.test(location??''))||(r.status===308&&location===`https://nexautoparts.co.nz${path}`);
    return {host,path,status:r.status,location,passed:official.has(host)?r.status===200:closed};
  }catch{return {host,path,passed:false,error:'network-or-timeout'};}
}
for(let i=0;i<hosts.length;i+=4){rows.push(...await Promise.all(hosts.slice(i,i+4).flatMap(host=>['/cart',...(official.has(host)?[]:['/api/vehicles/catalog'])].map(path=>one(host,path)))));}
for(const path of ['/checkout','/api/vehicles/catalog'])rows.push(await one('nexautoparts.co.nz',path));
const result={checkedAt:new Date().toISOString(),hosts:hosts.length,anonymous:true,credentialValuesRetained:false,rows,failed:rows.filter(row=>!row.passed).length};
fs.writeFileSync(`${dir}/production-entrypoints-after.json`,JSON.stringify(result,null,2));
console.log(JSON.stringify({hosts:hosts.length,checks:rows.length,failed:result.failed,failures:rows.filter(row=>!row.passed)}));
if(result.failed)process.exitCode=1;
