'use client';
import { useId, useRef, useState, type RefObject } from 'react';
import { ExternalLink, Play, X } from 'lucide-react';
import { installationVideoSource, type InstallationGuide, type InstallationVideoSource } from '@/src/interface/installation-guides';

type VideoDialogProps = {
  dialog: RefObject<HTMLDialogElement | null>;
  titleId: string;
  title: string;
  source: InstallationVideoSource;
  open: boolean;
  onClose: () => void;
};

function GuideVideoDialog({ dialog, titleId, title, source, open, onClose }: VideoDialogProps) {
  return <dialog ref={dialog} aria-labelledby={titleId} aria-modal="true" onClose={onClose}
    onCancel={event => event.stopPropagation()}
    className="m-auto max-h-[90dvh] w-[calc(100%-24px)] max-w-4xl overscroll-contain rounded-lg border border-black/10 bg-white p-3 text-ink shadow-panel backdrop:bg-black/60 sm:p-4">
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 id={titleId} className="min-w-0 font-black">{title}</h2>
      <button type="button" onClick={() => dialog.current?.close()} aria-label="Close video"
        className="grid h-11 w-11 shrink-0 place-items-center rounded hover:bg-zinc-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink">
        <X aria-hidden className="h-5 w-5"/>
      </button>
    </div>
    {open ? <iframe src={source.embedUrl} title={`${title} installation video`}
      referrerPolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen
      className="aspect-video min-h-[200px] w-full rounded bg-ink"/> : null}
    <div className="mt-2 flex justify-end">
      <a href={source.watchUrl} target="_blank" rel="noopener noreferrer"
        aria-label={`${title}, watch on YouTube, opens in new tab`}
        className="inline-flex min-h-11 items-center gap-2 rounded px-2 text-sm font-bold underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink">
        Watch on YouTube<ExternalLink aria-hidden className="h-4 w-4"/>
      </a>
    </div>
  </dialog>;
}

export function GuideVideo({ guide }: { guide: InstallationGuide }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const source = installationVideoSource(guide.videoUrl);
  const title = `Guide ${guide.number} · ${guide.armType}`;
  if (!source) return <p role="status" className="text-sm text-steel">Video unavailable</p>;
  return <>
    <button type="button" onClick={() => { setOpen(true); dialog.current?.showModal(); }}
      aria-label={`Watch guide ${guide.number} video, ${guide.armType}`} aria-haspopup="dialog"
      className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded bg-ink px-3 py-2 text-sm font-black text-white hover:bg-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink sm:w-auto">
      <Play aria-hidden className="h-4 w-4 shrink-0"/>Watch guide
    </button>
    <GuideVideoDialog dialog={dialog} titleId={titleId} title={title} source={source} open={open} onClose={() => setOpen(false)}/>
  </>;
}
