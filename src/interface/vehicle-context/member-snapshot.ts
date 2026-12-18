// Compact canonical IDs without discarding the exact selected membership set.
// This is transport encoding, not a token or an authorization decision.
export function encodeMemberSnapshot(ids:string[]) {
  if(!ids.length||ids.length>500||ids.some(id=>!/^ap_[a-f0-9]{20}$/.test(id)))return null;
  const bytes=ids.map(id=>id.slice(3).match(/.{2}/g)?.map(pair=>String.fromCharCode(Number.parseInt(pair,16))).join('')??'').join('');
  return btoa(bytes).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}

export function decodeMemberSnapshot(value:unknown):string[]|null {
  if(typeof value!=='string'||!value.length||value.length>6667||!/^[a-zA-Z0-9_-]+$/.test(value))return null;
  try{
    const binary=atob(value.replaceAll('-','+').replaceAll('_','/'));
    if(!binary.length||binary.length%10!==0||binary.length>5000)return null;
    const ids:string[]=[];
    for(let offset=0;offset<binary.length;offset+=10){
      const hex=[...binary.slice(offset,offset+10)].map(byte=>byte.charCodeAt(0).toString(16).padStart(2,'0')).join('');
      ids.push('ap_'+hex);
    }
    return encodeMemberSnapshot(ids)===value?ids:null;
  }catch{return null;}
}
