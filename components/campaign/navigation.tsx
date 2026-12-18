'use client';
import {useCampaign} from './use-campaign';

export function CampaignLinkLabel({fallback='Weekly Deals',shopNow=false}:{fallback?:string;shopNow?:boolean}) {
  const campaign=useCampaign();
  return <>{campaign.active?`${campaign.label}${shopNow?' · Shop Now':''}`:fallback}</>;
}
export function CampaignShippingLabel() {
  return <>Free NZ shipping on $50+</>;
}
