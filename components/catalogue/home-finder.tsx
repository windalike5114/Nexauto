'use client';

import { useVehicleContext } from '../vehicle-context';
import { LandingVehicleSelectionBar } from '../vehicle-selection-bar';
import { useHydrated } from '../use-hydrated';
import { LandingFinder } from './landing-finder';

export function HomeVehicleFinder() {
  const { changing, ready } = useVehicleContext();
  const hydrated = useHydrated();
  return <section id="vehicle-parts" className="scroll-mt-40 bg-slate-50 text-ink" aria-label="Find parts for your vehicle">
    {!hydrated || !ready ? <div className="mx-auto h-64 max-w-7xl animate-pulse bg-zinc-100" aria-label="Loading vehicle"/>
      : <><div hidden={!changing}><LandingVehicleSelectionBar/></div><LandingFinder/></>}
  </section>;
}
