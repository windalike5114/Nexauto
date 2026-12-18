import {CheckCircle2,CircleHelp} from 'lucide-react';
import type {PublicCatalogueEntry} from '@/src/interface/catalogue';

export function CatalogueFitmentLabel({status,reserveSpace}:{status:PublicCatalogueEntry['status'];reserveSpace:boolean}){
  const fits=status==='fits',conditional=status==='conditional';
  if(!fits&&!conditional&&!reserveSpace)return null;
  return <div className="mb-2 flex min-h-10 items-start min-[360px]:min-h-6" aria-hidden={!fits&&!conditional?true:undefined}>
    {fits||conditional?<p className={`inline-flex max-w-full items-start gap-1 rounded border px-1 py-0.5 text-xs font-bold leading-4 ${fits?'border-emerald-200 bg-emerald-50 text-emerald-800':'border-amber-300 bg-amber-50 text-amber-900'}`}>
      {fits?<CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden/>:<CircleHelp className="h-4 w-4 shrink-0" aria-hidden/>}
      <span className="min-w-0">{fits?'Fits your vehicle':'Possible fit · check details'}</span>
    </p>:null}
  </div>;
}
