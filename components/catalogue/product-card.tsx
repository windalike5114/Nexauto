import Image from 'next/image';
import Link from 'next/link';
import { catalogueDisplayTitle,catalogueMatchLabel,catalogueProductHref, type PublicCatalogueEntry } from '@/src/interface/catalogue';
import {CatalogueFitmentLabel} from './fitment-label';
import {CataloguePrice} from './price';
import {CatalogueAvailabilityLabel} from './availability-label';
import {CampaignBadge} from '@/components/campaign';
import {BulbPositionLabel} from '@/components/bulb-position-label';

export function CatalogueProductCard({entry,reserveFitmentSpace=false,reserveStockSpace=false,isLanding=false}:{entry:PublicCatalogueEntry;reserveFitmentSpace?:boolean;reserveStockSpace?:boolean;isLanding?:boolean}) {
  const matchLabel=catalogueMatchLabel(entry);
  const displayTitle=catalogueDisplayTitle(entry.name,entry.category);
  const specs = [entry.attributes.position?.join(' / '), entry.attributes['Bulb model']?.join(' / '),
    entry.attributes.Voltage?.join(' / '), entry.attributes.Power?.join(' / '), entry.attributes.filter_type?.join(' / ')].filter(Boolean).join(' · ');
  return <Link href={catalogueProductHref(entry.href)} prefetch={false}
    className="group flex min-w-0 flex-col overflow-hidden rounded-lg border border-black/10 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-panel">
    <div className="relative aspect-[4/3] shrink-0 bg-white">
      <CampaignBadge product={entry}/>
      <Image src={entry.image} alt={entry.name} fill
        sizes={isLanding ? '(min-width:1280px) 390px, (min-width:640px) 31vw, 47vw' : '(min-width: 1280px) 237px, (min-width: 1024px) calc(25vw - 84px), (min-width: 640px) 31vw, 47vw'} className="object-contain p-3"/>
    </div>
    <div className="flex flex-1 flex-col p-2.5 sm:p-3">
      {entry.category==='bulbs'&&entry.status==='fits'&&entry.vehiclePositions?.length ? <BulbPositionLabel positions={entry.vehiclePositions} className="mb-1"/> : null}
      <CatalogueFitmentLabel status={entry.status} reserveSpace={reserveFitmentSpace}/>
      <CatalogueAvailabilityLabel outOfStock={entry.outOfStock} reserveSpace={reserveStockSpace}/>
      <p className="truncate text-[10px] font-black tracking-wider text-signal">{entry.sku}</p>
      {matchLabel ? <p className="mt-1 text-[11px] leading-4 text-steel">{matchLabel}</p> : null}
      <h3 title={entry.name} className={`mt-1 min-h-[3.375rem] text-[13px] font-semibold leading-[1.125rem] sm:text-sm ${entry.category==='filters'||entry.category==='brakes'?'':'line-clamp-3'}`}>{displayTitle.title}</h3>
      {displayTitle.subtitle ? <p title={displayTitle.subtitle} className="mt-1 line-clamp-2 text-[11px] leading-4 text-steel">{displayTitle.subtitle}</p> : null}
      {specs ? <p title={specs} className="mt-1.5 line-clamp-1 text-[11px] font-bold leading-4 text-steel">{specs}</p> : null}
      {entry.condition ? <p title={entry.condition} className="mt-1.5 line-clamp-2 text-[11px] leading-4 text-steel">{entry.condition}</p> : null}
      <CataloguePrice entry={entry} hasDetailsIcon={!isLanding}/>
      {isLanding ? <span className="mt-3 rounded-md border border-ink px-2 py-2 text-center text-xs font-bold">View details</span> : null}
    </div>
  </Link>;
}
