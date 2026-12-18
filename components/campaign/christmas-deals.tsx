import Image from 'next/image';
import Link from 'next/link';
import {ArrowRight} from 'lucide-react';
import {christmas} from '@/src/domain/campaign';
import {formatMoney} from '@/src/interface/format';
import './christmas.css';

export function ChristmasDeals() {
  return <section className="christmas-deals" aria-labelledby="christmas-deals-heading">
    <div className="christmas-deals-inner">
      <div className="christmas-deals-heading">
        <h2 id="christmas-deals-heading">Christmas deals</h2>
        <Link href="/specials" prefetch={false}>Shop all deals <ArrowRight size={18} aria-hidden="true"/></Link>
      </div>
      <div className="christmas-deal-grid">
        <Link href="/parts?category=wipers" prefetch={false} className="christmas-deal-card christmas-wiper-deal">
          <Image src="/campaigns/black-friday-2026/wiper-photo-v2.png" alt="" width={1900} height={536} sizes="(min-width:768px) 35vw, 75vw"/>
          <div className="christmas-deal-copy">
            <h3>Front wiper pairs</h3>
            <p className="christmas-deal-price">{formatMoney(christmas.frontPairMinor/100)}</p>
            <span>Find my wipers <ArrowRight size={20} aria-hidden="true"/></span>
          </div>
        </Link>
        <Link href="/specials#christmas-bulbs" prefetch={false} className="christmas-deal-card christmas-bulb-deal">
          <Image src="/campaigns/christmas-2026/christmas-products-v2.webp" alt="" fill sizes="(min-width:768px) 50vw, 100vw"/>
          <div className="christmas-deal-copy">
            <h3>Light bulbs</h3>
            <p className="christmas-deal-price"><small>UP TO</small>{christmas.combinedGeneralBulbPercent}% <b>OFF</b></p>
            <p className="christmas-deal-selected">Selected bulbs with an eligible front wiper pair</p>
            <span>Shop bulbs <ArrowRight size={20} aria-hidden="true"/></span>
          </div>
        </Link>
      </div>
    </div>
  </section>;
}
