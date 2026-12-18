import type { CatalogueCategory } from '../../domain/catalogue';

export type CatalogueDisplayTitle = { title: string; subtitle: string };

export function catalogueDisplayTitle(name: string, category: CatalogueCategory): CatalogueDisplayTitle {
  if (category !== 'filters' && category !== 'brakes') return { title: name, subtitle: '' };
  const interchange = name.match(/\s*(\(Interchangeable with [^)]+\))\s*$/i)?.[1] ?? '';
  const description = interchange ? name.slice(0, name.lastIndexOf(interchange)).trim() : name;
  const split = category === 'brakes'
    ? description.match(/^(.*?)(?:\s*·\s*|\s+(?=Fits\s))(.+)$/i)
    : description.match(/^(.*?)\s+(Fits\s+.+)$/i);
  return {
    title: [split?.[1]?.trim() ?? description, interchange].filter(Boolean).join(' '),
    subtitle: split?.[2]?.trim() ?? '',
  };
}
