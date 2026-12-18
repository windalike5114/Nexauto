'use client';
import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { VehicleFinder } from '@/components/vehicle-finder';
import type { VehicleContext } from '@/src/domain/vehicle';
import type { GuideMatch } from '@/src/domain/installation-guides';
import { readRefinedInstallationGuide } from '@/src/interface/installation-guides';

export function GuideRefinement({ vehicle, onMatch }: { vehicle: VehicleContext; onMatch: (match: GuideMatch) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef<AbortController | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => () => request.current?.abort(), []);
  function close() {
    request.current?.abort();
    setBusy(false); setError(''); setOpen(false);
    dialog.current?.close();
  }
  async function submit(draft: VehicleContext) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true); setError('');
    try {
      const match = await readRefinedInstallationGuide(draft, controller.signal);
      if (!controller.signal.aborted) { close(); onMatch(match); }
    } catch { if (!controller.signal.aborted) { setError('Guide match unavailable. Please try again.'); setBusy(false); } }
  }
  return <>
    <button type="button" onClick={() => { setOpen(true); dialog.current?.showModal(); }} className="ml-3 inline-flex min-h-11 items-center font-bold underline underline-offset-4">Refine vehicle</button>
    <dialog ref={dialog} aria-labelledby="guide-refine-title" aria-modal="true" onCancel={event => { event.preventDefault(); event.stopPropagation(); close(); }}
      className="m-auto max-h-[90dvh] w-[calc(100%-32px)] max-w-3xl overflow-auto rounded-lg border border-black/10 bg-white p-5 text-ink shadow-panel backdrop:bg-black/60">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 id="guide-refine-title" className="text-xl font-black">Refine vehicle</h3>
        <button type="button" aria-label="Cancel vehicle refinement" onClick={close} className="grid h-11 w-11 place-items-center rounded hover:bg-zinc-100"><X aria-hidden className="h-5 w-5"/></button>
      </div>
      {open ? <GuideRefinementFields vehicle={vehicle} busy={busy} submit={submit}/> : null}
      {error ? <p role="alert" className="mt-3 text-sm text-red-700">{error}</p> : null}
    </dialog>
  </>;
}

function GuideRefinementFields({ vehicle, busy, submit }: { vehicle: VehicleContext; busy: boolean; submit: (vehicle: VehicleContext) => void }) {
  return <fieldset disabled={busy} aria-busy={busy}>
    <VehicleFinder appearance="embedded" initialSelection={vehicle} intent="refine" initialMode="professional" requireExact onSelect={submit}/>
    {busy ? <p role="status" className="mt-3 text-sm text-steel">Finding your guide…</p> : null}
  </fieldset>;
}
