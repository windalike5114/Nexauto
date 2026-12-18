import type { ReactNode } from 'react';
import { privatePageMetadata } from '@/src/interface/seo';

export const metadata = privatePageMetadata;

export default function AdminIndexingBoundary({ children }: { children: ReactNode }) {
  return children;
}
