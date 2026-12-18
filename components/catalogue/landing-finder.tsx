'use client';

import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { VehicleFinder } from '../vehicle-finder';
import { useVehicleContext } from '../vehicle-context';
import { appRoute } from '@/src/interface/navigation';
import { usePathname } from 'next/navigation';
import { vehicleSelectionDestination } from '@/src/interface/vehicle-session';

const categories = [
  {label: 'Wipers', href: '/shop?category=wipers', image: '/products/wiper-blade.png'},
  {label: 'Brake pads', href: '/shop?category=brakes', image: '/products/brake-pads-category.png'},
  {label: 'Oil filters', href: '/shop?category=filters', image: '/products/vehicle-oil-filter.png'},
  {label: 'Bulbs', href: '/shop?category=bulbs', image: '/products/halogen-bulb.png'},
];

export function LandingFinder({children}: {children?: ReactNode}) {
  const pathname = usePathname();
  const { changing, selectVehicle } = useVehicleContext();
  return <div className="mx-auto max-w-7xl space-y-8 px-4 py-6 sm:px-6 lg:px-8">
    {!changing ? <VehicleFinder onSelect={selection => selectVehicle(selection,vehicleSelectionDestination(pathname))}
      title="Find parts for your vehicle" submitLabel="Find parts for my vehicle"/> : null}
    <section aria-labelledby="landing-categories-heading">
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 id="landing-categories-heading" className="text-2xl font-black">Shop by category</h2>
        <Link href="/shop" prefetch={false} className="text-sm font-bold underline">All products</Link>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {categories.map(category => <Link key={category.href} href={appRoute(category.href)} prefetch={false}
          className="group relative overflow-hidden rounded-xl border border-black/10 bg-white">
          <div className="relative aspect-[2/1]"><Image src={category.image} alt="" fill sizes="(min-width:640px) 23vw, 46vw" className="object-contain p-3"/></div>
          <span className="flex items-center justify-between gap-2 px-4 pb-4 text-sm font-black">{category.label}<ArrowRight className="h-4 w-4" aria-hidden/></span>
        </Link>)}
      </div>
    </section>
    {children}
  </div>;
}
