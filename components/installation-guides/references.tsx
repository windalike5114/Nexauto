'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CarFront } from 'lucide-react';
import { useVehicleContext } from '@/components/vehicle-context';
import { sameVehicleContext, type VehicleContext } from '@/src/domain/vehicle';
import type { GuideMatch } from '@/src/domain/installation-guides';
import { guideNumberFromTopic, type InstallationGuide } from '@/src/interface/installation-guides';
import { GuideRows } from './rows';
import { GuideRefinement } from './refinement';
import { useGuideNavigation } from './navigation';

type Props = { guides: InstallationGuide[]; match: GuideMatch; checkedVehicle: VehicleContext | null };
export function WiperGuideReferences({ guides, match: initial, checkedVehicle }: Props) {
  const { vehicle, ready, changing, navigating, selectionRevision, contextError } = useVehicleContext();
  const router = useRouter();
  const [refined, setRefined] = useState<{ vehicle: VehicleContext; revision: number; match: GuideMatch } | null>(null);
  const current = sameVehicleContext(vehicle, checkedVehicle);
  const refinedMatch = refined?.revision === selectionRevision && sameVehicleContext(refined.vehicle, checkedVehicle) ? refined.match : null;
  const match: GuideMatch = current ? refinedMatch ?? initial : { status: vehicle ? 'unavailable' : 'none' };
  const navigation = useGuideNavigation(guides, match, ready && current && !changing && !navigating, JSON.stringify([checkedVehicle, initial, selectionRevision]));
  function acceptRefinement(result: GuideMatch) {
    if (!checkedVehicle) return;
    setRefined({ vehicle: checkedVehicle, revision: selectionRevision, match: result });
    navigation.reveal(result);
  }
  return <section ref={navigation.container} id="adapter-references" className="overflow-hidden rounded-lg border border-black/10 bg-white shadow-sm">
    <div className="border-b border-black/10 p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 id="adapter-heading" className="text-lg font-bold">Front wiper adapters</h2>
        <GuideLookupButton/>
      </div>
      {(!current || navigating) && vehicle && !contextError ? <p role="status" className="mt-3 text-sm text-steel">Finding your guide…</p>
        : <GuideMatchStatus match={match} vehicle={checkedVehicle} onMatch={acceptRefinement} onRetry={()=>router.refresh()}/>}
    </div>
    <table className="w-full border-collapse text-left text-sm" aria-labelledby="adapter-heading">
      <thead className="bg-ink text-white"><tr>
        <th scope="col" className="w-14 px-3 py-3 font-black lg:px-4">No.</th>
        <th scope="col" className="hidden px-4 py-3 font-black lg:table-cell">Vehicle examples</th>
        <th scope="col" className="px-3 py-3 font-black lg:px-4">Wiper arm type</th>
        <th scope="col" className="w-14 px-2 py-3 font-black lg:w-28 lg:px-4"><span className="hidden lg:inline">Guide</span><span className="sr-only lg:hidden">Guide actions</span></th>
      </tr></thead>
      <tbody><GuideRows guides={guides} open={navigation.open} matched={guideNumberFromTopic(match)} toggle={navigation.toggle}/></tbody>
    </table>
  </section>;
}

function GuideLookupButton() {
  const { ready, changing, changeVehicle } = useVehicleContext();
  return <button type="button" onClick={changeVehicle} disabled={!ready} aria-expanded={changing} aria-controls="global-vehicle-editor"
    className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded bg-signal px-5 text-sm font-black text-white hover:bg-red-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-50 sm:w-auto">
    <CarFront aria-hidden className="h-4 w-4"/>Find my guide
  </button>;
}

type MatchStatusProps = { match: GuideMatch; vehicle: VehicleContext | null; onMatch: (result: GuideMatch) => void; onRetry: () => void };
function GuideMatchStatus({ match, vehicle, onMatch, onRetry }: MatchStatusProps) {
  const messages = { ambiguous: 'More than one guide may apply.', partial: "We can't confirm one guide for this vehicle.", missing: 'No verified guide for this vehicle.', unavailable: 'Guide match unavailable.' };
  if (match.status === 'none' || match.status === 'matched') return null;
  return <div className="mt-3 flex flex-wrap items-center text-sm text-steel">
    <span role="status">{messages[match.status]}</span>
    {vehicle && (match.status === 'ambiguous' || match.status === 'partial') ? <GuideRefinement vehicle={vehicle} onMatch={onMatch}/> : null}
    {match.status === 'unavailable' ? <button type="button" onClick={onRetry} className="ml-3 min-h-11 font-bold underline underline-offset-4">Retry</button> : null}
  </div>;
}
