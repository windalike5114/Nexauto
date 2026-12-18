import type { FitmentDecision, FitmentProduct, WiperEvidence } from './types';
import { coverageStatus } from './coverage';
const usable = (value: number | null | undefined): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;
function complete(row: WiperEvidence, product:FitmentProduct) {
  if(product.rearLength!==undefined)return usable(row.rearLengthIn);
  if(product.frontSingle!==undefined)return row.frontBladeCount===1 && usable(row.driverLengthIn) && row.passengerLengthIn===null;
  return row.frontBladeCount!==1 && usable(row.driverLengthIn) && usable(row.passengerLengthIn);
}
function matches(row: WiperEvidence, product: FitmentProduct) {
  if (product.rearLength !== undefined) return usable(product.rearLength) && row.rearLengthIn === product.rearLength;
  if(product.frontSingle!==undefined)return usable(product.frontSingle)&&row.driverLengthIn===product.frontSingle;
  const pair = product.frontPair ?? [];
  return pair.length === 2 && pair.every(usable) && [row.driverLengthIn, row.passengerLengthIn].sort((a,b) => Number(b)-Number(a)).join('/') === [...pair].sort((a,b) => b-a).join('/');
}
function identity(row: WiperEvidence, rear: boolean) {
  // Connectors belong to the application-to-wiper mapping, independently of blade stock or positions.
  return rear ? JSON.stringify([row.rearLengthIn]) : JSON.stringify([row.driverLengthIn, row.passengerLengthIn]);
}
export function wiperDecision(ids: string[], product: FitmentProduct, evidence: WiperEvidence[]): FitmentDecision {
  const rear = product.rearLength !== undefined, conditions = new Set<string>();
  const matchedApplicationIds = [...new Set(ids)].filter(id => {
    const configurations = evidence.filter(row => row.applicationId === id && complete(row, product));
    const matching = configurations.filter(row => matches(row, product));
    if (!matching.length) return false;
    if (new Set(configurations.map(row => identity(row, rear))).size > 1) conditions.add('Published configurations differ; confirm blade lengths and positions.');
    return true;
  });
  const coverage = coverageStatus(ids, matchedApplicationIds);
  return { status: coverage === 'fits' && conditions.size ? 'conditional' : coverage, matchedApplicationIds, conditions: [...conditions] };
}
