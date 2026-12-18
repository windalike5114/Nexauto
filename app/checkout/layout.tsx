import type { ReactNode } from 'react';
import { privatePageMetadata } from '@/src/interface/seo';

export const metadata = privatePageMetadata;

export default function CheckoutIndexingBoundary({ children }: { children: ReactNode }) {
  return children;
}
