'use client';
import Link from 'next/link';
import {usePathname,useSearchParams} from 'next/navigation';
import {ChevronRight} from 'lucide-react';
import {appRoute,buildBreadcrumbTrail} from '@/src/interface/navigation';
import {useVehicleContext} from '../vehicle-context';
import {CampaignLinkLabel} from '../campaign';

export function SiteBreadcrumbs(){
  const pathname=usePathname(),search=useSearchParams(),{vehicle}=useVehicleContext();
  const items=buildBreadcrumbTrail(pathname,search.get('category'),Boolean(vehicle));
  if(!items.length)return null;
  return <nav aria-label="Breadcrumb" className="border-b border-black/10 bg-white text-sm font-bold text-steel">
    <ol className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2 sm:px-6 lg:px-8">
      {items.map((item,index)=><li key={index} className="flex min-w-0 items-center gap-2">
        {index>0?<ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden/>:null}
        {item.href?<Link href={appRoute(item.href)} className="inline-flex min-h-9 items-center hover:text-signal hover:underline">{item.label}</Link>
          :<span aria-current="page" className="break-words py-2 text-ink">{pathname==='/specials'?<CampaignLinkLabel/>:item.label}</span>}
      </li>)}
    </ol>
  </nav>;
}
