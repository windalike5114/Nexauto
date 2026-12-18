'use client';

import {LoaderCircle} from 'lucide-react';
import {useLinkStatus} from 'next/link';

export function LinkFeedback() {
  const {pending} = useLinkStatus();

  return <span role="status" className={pending ? 'inline-flex shrink-0' : 'sr-only'}>
    {pending && <>
      <LoaderCircle aria-hidden className="h-4 w-4 motion-safe:animate-spin"/>
      <span className="sr-only">Loading</span>
    </>}
  </span>;
}
