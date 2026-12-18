import 'server-only';
import { makeReadInstallationGuide, makeReadVehicleInstallationGuide } from '../../../application/installation-guides';
import { makeResolveVehicleSelection } from '../../../application/vehicle-selection';
import type { GuideMatch } from '../../../domain/installation-guides';
import type { VehicleContext } from '../../../domain/vehicle';
import { makeInstallationGuideRepository } from '../../installation-guides';
import { createGuideMatchHandler } from '../../../interface/installation-guide-match';
import { fitmentRepository } from '../fitment';
import { vehicleRepository } from '../vehicle';
import { readVehicleContextState } from '../vehicle-selection';
import { guardFitmentApiRequest } from '../quota';

const readGuide = makeReadInstallationGuide(makeInstallationGuideRepository(), fitmentRepository);
const resolve = makeResolveVehicleSelection(vehicleRepository);
const matchVehicle = makeReadVehicleInstallationGuide(readGuide, resolve);

export async function loadInstallationGuideMatch() {
  const state = await readVehicleContextState();
  if (!state.vehicle) return { checkedVehicle: null, match: { status: state.status === 'missing' ? 'none' : 'unavailable' } satisfies GuideMatch };
  const result = await matchVehicle(state.vehicle);
  return { checkedVehicle: state.vehicle, match: result.ok ? result.value : { status: 'unavailable' } satisfies GuideMatch };
}

async function refineGuide(draft: VehicleContext) {
  const state = await readVehicleContextState();
  return matchVehicle(state.vehicle, draft);
}

export const installationGuidePOST = createGuideMatchHandler({ read: refineGuide, guard: guardFitmentApiRequest });
