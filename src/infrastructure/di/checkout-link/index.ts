import 'server-only';
import { makePrepareCheckoutLink } from '../../../application/checkout-link';
import { vehicleRepository } from '../vehicle';
import { wiperReader } from '../storefront-read';
import { fitmentRepository } from '../fitment';
import { getWiperSetPreviewImage } from '@/lib/wiper-product-images';

export const prepareCheckoutLink = makePrepareCheckoutLink({
  vehicles: vehicleRepository, wipers: wiperReader, fitments: fitmentRepository, image: getWiperSetPreviewImage,
});
