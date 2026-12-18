import {z} from 'zod';
import catalog from '@/data/oil-filters/catalog.json';
import {legacyProductSku,type LegacyProductReferences} from '../../domain/commerce';

const rows=z.array(z.object({sku:z.string().regex(/^NOF\d{4}$/),topstarRef:z.string().min(1)})).parse(catalog);
const references=rows.map(row=>({sku:row.sku,slug:`topstar-oil-filter-${row.topstarRef.toLowerCase()}`}));

export function makeLegacyProductReferences():LegacyProductReferences{
  return {findSku:slug=>legacyProductSku(slug,references)};
}
