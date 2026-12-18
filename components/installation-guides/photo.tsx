'use client';
import Image from 'next/image';
import { useId, useRef } from 'react';
import { X, ZoomIn } from 'lucide-react';
type ReferenceImageProps = { src?: string; number: string; kind: 'adapter' | 'arm' };
export function GuideReferenceImage({ src, number, kind }: ReferenceImageProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const title = `${kind === 'arm' ? 'Wiper arm' : 'Adapter'} ${number}`;
  const width = kind === 'arm' ? 'w-[150px]' : 'w-[84px] lg:w-[150px]';
  const frame = `h-[84px] ${width} shrink-0 overflow-hidden rounded border border-black/10 bg-white lg:h-[112.5px]`;
  if (!src) return <div role="img" aria-label={`${title} image not available`} className={`${frame} grid place-items-center p-2 text-center text-xs text-steel`}>Image not available</div>;
  return <>
    <button type="button" className={`${frame} relative cursor-zoom-in focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink`}
      onClick={() => dialog.current?.showModal()} aria-label={`Enlarge image, ${title.toLowerCase()}`}>
      <Image src={src} alt={title} width={150} height={113} sizes={kind === 'arm' ? '150px' : '(min-width: 1024px) 150px, 84px'} className="h-full w-full object-contain"/>
      <ZoomIn aria-hidden className="absolute bottom-1 right-1 h-4 w-4 rounded bg-white/90 text-ink"/>
    </button>
    <dialog ref={dialog} aria-labelledby={titleId} aria-modal="true" onCancel={event => event.stopPropagation()}
      className="m-auto max-h-[90dvh] w-[calc(100%-32px)] max-w-3xl rounded-lg border border-black/10 bg-white p-4 text-ink shadow-panel backdrop:bg-black/60">
      <div className="flex items-center justify-between gap-4">
        <h3 id={titleId} className="font-black">{title}</h3>
        <button type="button" onClick={() => dialog.current?.close()} aria-label="Close image" className="grid h-11 w-11 place-items-center rounded hover:bg-zinc-100"><X aria-hidden className="h-5 w-5"/></button>
      </div>
      <Image src={src} alt={title} width={1024} height={1024} sizes="(min-width: 768px) 736px, 90vw" className="mt-3 max-h-[70dvh] w-full object-contain"/>
    </dialog>
  </>;
}
