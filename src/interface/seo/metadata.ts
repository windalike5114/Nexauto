import type { Metadata } from 'next';

export const siteUrl = 'https://nexautoparts.co.nz';

export function absoluteSiteUrl(path: string) {
  return new URL(path, siteUrl).href;
}

export function publicPageMetadata(input: {
  title: string;
  description: string;
  path: string;
  image?: string | {src:string; width:number; height:number; alt:string};
}): Metadata {
  const title = `${input.title} | NexAutoParts`;
  const url = absoluteSiteUrl(input.path);
  const image = input.image ?? '/home/parts-support-hero.png';
  const images = [typeof image === 'string' ? absoluteSiteUrl(image) : {
    url:absoluteSiteUrl(image.src),width:image.width,height:image.height,alt:image.alt,
  }];
  return {
    title: { absolute: title },
    description: input.description,
    alternates: { canonical: url },
    openGraph: {
      type: 'website', title, description: input.description, url,
      siteName: 'NexAutoParts', locale: 'en_NZ', images,
    },
    twitter: { card: 'summary_large_image', title, description: input.description, images },
  };
}

export const privatePageMetadata: Metadata = {
  robots: { index: false, follow: false },
};
