'use client';
import {campaignPercent,christmas,isChristmasFrontPair,type CampaignIdentity} from '@/src/domain/campaign';
import {useCampaign} from './use-campaign';

export function CampaignBadge({product}:{product:CampaignIdentity}) {
  const state=useCampaign(),active=state.active;
  const percent=active?campaignPercent(product):0;
  return percent?<span className="absolute left-2 top-2 z-10 rounded bg-signal px-2.5 py-1 text-xs font-black text-white shadow-sm">{state.id===christmas.id&&isChristmasFrontPair(product)?"Christmas deal":`${percent}% OFF`}</span>:null;
}
