'use client';
import {campaignPrice,type CampaignProduct} from '@/src/domain/campaign';
import {formatMoney} from '@/src/interface/format';
import {useCampaign} from './use-campaign';

export function CampaignProductPrice({product}:{product:CampaignProduct}) {
  useCampaign();
  const current=campaignPrice(product);
  const reference=current.compareAtPrice;
  return <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
    <span className="text-3xl font-black sm:text-4xl">{current.price>0?formatMoney(current.price):'Price unavailable'}</span>
    {reference&&reference>current.price?<><s className="text-base font-bold text-steel">{formatMoney(reference)}</s>
      <span className="text-sm font-black text-signal">Save {formatMoney(reference-current.price)}</span></>:null}
  </div>;
}
