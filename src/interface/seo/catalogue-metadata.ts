import type { Metadata } from 'next';
import { publicPageMetadata } from './metadata';

const categories = [
  { id: 'wipers', title: 'Wiper Blades NZ', description: 'Compare front wiper pairs by blade size and vehicle fitment. Check your exact vehicle and adapter before ordering.' },
  { id: 'filters', title: 'Oil Filters NZ', description: 'Find oil filters by part number and vehicle. Check engine, dimensions and filter construction before ordering.' },
  { id: 'brakes', title: 'Brake Pads NZ', description: 'Find brake pad sets by reference number and vehicle. Check axle position, dimensions and fitment before ordering.' },
  { id: 'bulbs', title: 'Car Light Bulbs NZ', description: 'Compare car light bulbs by model, voltage, power and base. Check your vehicle and pack quantity before ordering.' },
];

export function cataloguePageMetadata(params: Record<string, string | undefined>): Metadata {
  const category = categories.find(entry => entry.id === params.category);
  const path = category ? `/shop?category=${category.id}` : '/shop';
  const metadata = publicPageMetadata({
    title: category?.title ?? 'Auto Parts NZ',
    description: category?.description ?? 'Browse wiper blades, oil filters, brake pads and light bulbs by specification, part number or vehicle.',
    path,
  });
  const personalSearch = Boolean(params.q || params.fit === 'vehicle' || params.deals === '1')
    || Object.entries(params).some(([key, value]) => key.startsWith('f.') && Boolean(value));
  return personalSearch ? { ...metadata, robots: { index: false, follow: true } } : metadata;
}
