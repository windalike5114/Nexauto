import { Fragment } from 'react';
import { ChevronDown } from 'lucide-react';
import type { InstallationGuide } from '@/src/interface/installation-guides';
import { GuideReferenceImage } from './photo';
import { GuideVideo } from './video';

type RowProps = { guide: InstallationGuide; open: boolean; matched: boolean; toggle: (number: string) => void };
function GuideRow({ guide, open, matched, toggle }: RowProps) {
  return <tr id={`adapter-${guide.number}`} style={{ scrollMarginTop: 'var(--guide-header-offset, 180px)' }}
    onClick={event => {
      if (window.getSelection()?.toString() || event.target instanceof Element && event.target.closest('button,a')) return;
      toggle(guide.number);
    }} className={`cursor-pointer border-t border-black/10 align-top hover:bg-zinc-50 ${matched ? 'bg-red-50' : ''}`}>
    <td className={`px-3 py-4 font-mono text-lg font-black text-signal lg:px-4 ${matched ? 'shadow-[inset_3px_0_0_#E50914]' : ''}`}>{guide.number}</td>
    <td className="hidden px-4 py-4 font-bold leading-6 text-ink lg:table-cell">{guide.vehicleExamples || <><span aria-hidden>—</span><span className="sr-only">No vehicle examples</span></>}</td>
    <td className="px-3 py-4 font-bold leading-6 text-steel lg:px-4">
      {guide.armType}{matched ? <span className="mt-1 block text-xs font-bold text-red-700">Guide for your vehicle</span> : null}
    </td>
    <td className="px-2 py-2 lg:px-4 lg:py-4">
      <button id={`guide-toggle-${guide.number}`} type="button" onClick={() => toggle(guide.number)} aria-expanded={open}
        aria-controls={`guide-panel-${guide.number}`} aria-label={`Guide ${guide.number}, ${guide.armType}`}
        className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded border border-black/15 px-2 text-xs font-black text-ink hover:border-ink focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink lg:px-3 ${open ? 'bg-zinc-100' : 'bg-white'}`}>
        <span className="hidden lg:inline">Guide</span><ChevronDown aria-hidden className={`h-4 w-4 shrink-0 motion-safe:transition-transform ${open ? 'rotate-180' : ''}`}/>
      </button>
    </td>
  </tr>;
}

function GuideDetail({ guide }: { guide: InstallationGuide }) {
  return <section role="region" aria-labelledby={`guide-toggle-${guide.number}`} className="lg:pl-14">
    <div className={guide.armImage ? 'flex flex-col gap-3 sm:flex-row sm:items-start lg:gap-6' : 'flex items-start gap-3 lg:gap-6'}>
      <GuideImages guide={guide}/>
      <div className="min-w-0 flex-1">
        <GuideVideo guide={guide}/>
        <p className="mt-2 text-xs leading-6 text-steel">Support the arm. Do not force the fitting.</p>
      </div>
    </div>
    {guide.vehicleExamples ? <p className="mt-3 text-sm leading-6 text-steel lg:hidden">{guide.vehicleExamples}</p> : null}
  </section>;
}

function GuideImages({ guide }: { guide: InstallationGuide }) {
  return <div className="flex max-w-full flex-wrap items-start gap-3 sm:flex-nowrap">
    <GuideReferenceImage src={guide.image} number={guide.number} kind="adapter"/>
    {guide.armImage ? <GuideReferenceImage src={guide.armImage} number={guide.number} kind="arm"/> : null}
  </div>;
}

export function GuideRows({ guides, open, matched, toggle }: { guides: InstallationGuide[]; open: string | null; matched: string | null; toggle: (number: string) => void }) {
  return guides.map(guide => <Fragment key={guide.number}>
    <GuideRow guide={guide} open={open === guide.number} matched={matched === guide.number} toggle={toggle}/>
    <tr id={`guide-panel-${guide.number}`} hidden={open !== guide.number} className="border-t border-black/10 bg-zinc-50/70">
      <td colSpan={4} className="px-3 py-5 lg:px-4">{open === guide.number ? <GuideDetail guide={guide}/> : null}</td>
    </tr>
  </Fragment>);
}
