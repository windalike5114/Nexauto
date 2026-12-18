'use client';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { useVehicleContext } from '../vehicle-context';
import { usePathname } from 'next/navigation';
import './christmas.css';
import './compact-hero.css';

export function ChristmasHero() {
  const {vehicle} = useVehicleContext();
  const pathname = usePathname();
  return <section className="christmas-hero christmas-hero-compact" data-campaign-hero aria-label="Christmas road trip deals">
    <div className="christmas-main">
    <Image src="/campaigns/christmas-2026/christmas-products-v2.webp" alt="" fill priority sizes="100vw" className="christmas-backdrop"/>
    <div className="christmas-hero-inner">
      <div className="christmas-copy">
        <p className="christmas-date">CHRISTMAS DEALS · 1–24 DECEMBER</p>
        <h1>Wipers &amp; bulbs</h1>
        <p className="christmas-discount"><span>UP TO</span><strong>40<small>%</small><span>OFF</span></strong></p>
        <p className="christmas-selection">Selected bulbs with an eligible front wiper pair</p>
        <div className="christmas-actions">
          <Link href={vehicle && pathname === '/' ? '/shop' : '#vehicle-parts'} prefetch={false} className="christmas-primary">{vehicle ? 'View parts for my vehicle' : 'Find parts for my vehicle'}<ArrowRight size={18} aria-hidden/></Link>
        </div>
      </div>
    <ChristmasProductStage/>
    </div>
    </div>
    <div className="christmas-delivery"><strong>FREE NZ SHIPPING ON $50+</strong></div>
  </section>;
}

function ChristmasProductStage() {
  return <div className="christmas-stage">
    <Image src="/campaigns/christmas-2026/christmas-products-v2.webp" alt="" fill sizes="(max-width:639px) 100vw, 1px" className="christmas-stage-backdrop"/>
    <Image src="/campaigns/black-friday-2026/wiper-photo-v2.png" alt="NexAuto front wiper blade" width={1900} height={536}
      priority sizes="(min-width:1024px) 58vw, 100vw" className="christmas-wiper"/>
  </div>;
}
