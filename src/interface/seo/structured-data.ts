import { blobMediaAssets } from '../media';
import { absoluteSiteUrl, siteUrl } from './metadata';

export type ProductSearchDetails = {
  name: string;
  description: string;
  sku: string;
  category: string;
  path: string;
  images: string[];
  price: number;
  purchasable: boolean;
  inventoryQuantity?: number;
};

export function productStructuredData(product: ProductSearchDetails) {
  const url = absoluteSiteUrl(product.path);
  const hasOffer = Number.isFinite(product.price) && product.price > 0
    && (product.purchasable || product.inventoryQuantity === 0);
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    '@id': `${url}#product`,
    name: product.name,
    description: product.description,
    sku: product.sku,
    category: product.category,
    url,
    image: product.images.map(absoluteSiteUrl),
    ...(hasOffer ? { offers: {
      '@type': 'Offer',
      url,
      priceCurrency: 'NZD',
      price: product.price,
      availability: `https://schema.org/${product.purchasable ? 'InStock' : 'OutOfStock'}`,
      seller: { '@id': `${siteUrl}/#organization` },
    } } : {}),
  };
}

export function organizationStructuredData() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `${siteUrl}/#organization`,
    name: 'NexAutoParts',
    url: siteUrl,
    logo: blobMediaAssets.brand.mainLogo,
    sameAs: [
      'https://www.facebook.com/profile.php?id=61591840591936',
      'https://www.instagram.com/nexautoparts_nz/',
      'https://www.youtube.com/@Nexautoparts',
    ],
  };
}

export function serializeStructuredData(data: unknown) {
  return (JSON.stringify(data) ?? 'null').replace(/</g, '\\u003c');
}
