import Image from 'next/image';
import Link from 'next/link';
import {ArrowRight} from 'lucide-react';
import {appRoute} from '@/src/interface/navigation';

const categories = [
  {label: 'Brake pads', href: '/shop?category=brakes'},
  {label: 'Oil filters', href: '/shop?category=filters'},
  {label: 'Wipers', href: '/shop?category=wipers'},
  {label: 'Bulbs', href: '/shop?category=bulbs'},
];

export function RoadTripHero() {
  return <section className="road-trip-hero road-trip-compact" aria-labelledby="road-trip-heading">
    <Image src="/campaigns/christmas-2026/road-trip-summer-v1.webp"
      alt="A silver SUV beside a sunlit New Zealand coastal bay in summer"
      fill loading="eager" sizes="100vw" className="road-trip-backdrop"/>
    <div className="road-trip-inner">
      <div className="road-trip-copy">
        <h2 id="road-trip-heading">Road-trip<br/>ready.</h2>
        <p>Before the holiday drive, check your brake pads, oil filter, wipers and bulbs.</p>
        <Link href="#vehicle-parts" prefetch={false} className="road-trip-primary">Find parts for my vehicle <ArrowRight size={18} aria-hidden="true"/></Link>
        <nav className="road-trip-categories" aria-label="Road trip maintenance parts">
          {categories.map(category => <Link key={category.label} href={appRoute(category.href)} prefetch={false}>
            {category.label}<ArrowRight size={16} aria-hidden="true"/>
          </Link>)}
        </nav>
      </div>
    </div>
    <div className="christmas-delivery"><strong>FREE NZ SHIPPING ON $50+</strong></div>
  </section>;
}
