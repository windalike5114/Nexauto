'use client';
import {ArrowRight} from 'lucide-react';
import {catalogueComparePriceLabel,cataloguePriceLabel,type PublicCatalogueEntry} from '@/src/interface/catalogue';
import {campaignPrice} from '@/src/domain/campaign';
import {useCampaign} from '@/components/campaign';

export function CataloguePrice({entry,hasDetailsIcon=true}:{entry:PublicCatalogueEntry;hasDetailsIcon?:boolean}){
  useCampaign();
  entry={...entry,...campaignPrice(entry)};
  const comparePrice=catalogueComparePriceLabel(entry);
  return <div className="mt-auto flex items-end justify-between gap-2 pt-3">
    <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
      <span className="text-lg font-black">{cataloguePriceLabel(entry)}</span>
      {comparePrice?<span className="text-xs font-bold text-steel"><span className="sr-only">Reference price </span><s>{comparePrice}</s></span>:null}
    </div>
    {hasDetailsIcon ? <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-zinc-100 group-hover:bg-signal group-hover:text-white">
      <span className="sr-only">View details</span><ArrowRight className="h-3.5 w-3.5" aria-hidden/>
    </span> : null}
  </div>;
}
