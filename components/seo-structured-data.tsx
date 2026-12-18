import { serializeStructuredData } from '@/src/interface/seo';

export function SeoStructuredData({ data }: { data: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeStructuredData(data) }} />;
}
