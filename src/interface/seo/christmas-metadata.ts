import {christmas} from '@/src/domain/campaign';
import {publicPageMetadata} from './metadata';

export function christmasPageMetadata(path:string) {
  return publicPageMetadata({
    title:'Christmas Deals – Selected Bulbs Up to 40% Off',
    description:`Save up to 40% on selected bulbs with an eligible front wiper pair. Free NZ shipping on $50+. ${christmas.dates}.`,
    path,
    image:{
      src:'/campaigns/christmas-2026/christmas-share-v1.jpg',width:1200,height:630,
      alt:'NexAutoParts Christmas deals: selected bulbs up to 40% off with an eligible front wiper pair, 1–24 December.',
    },
  });
}
