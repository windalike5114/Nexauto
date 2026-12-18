'use client';
import Link from 'next/link';
import {christmas, christmasBulbPercent, type ChristmasBulbProduct} from '@/src/domain/campaign';
import {useCampaign} from './use-campaign';

export function ChristmasBulbOffer({product}: {product: ChristmasBulbProduct}) {
  const percent = christmasBulbPercent(product,true);
  if (useCampaign().id !== christmas.id || !percent) return null;
  return <p className="mt-4 rounded-lg bg-emerald-50 p-4 text-sm font-semibold leading-6 text-emerald-950">
    Get {percent}% off this bulb when you add an eligible front wiper pair. <Link href="/parts?category=wipers" className="underline">Find my wipers</Link>
  </p>;
}
