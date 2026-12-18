import {wiperDecision, type FitmentProduct, type WiperEvidence} from '../fitment';

export type WiperConnectorSnapshot = {
  version: 1;
  position: 'front_pair' | 'front_single' | 'rear';
  status: 'selected' | 'pending' | 'issue';
  reason: 'confirmed' | 'vehicle_not_selected' | 'fitment_unverified' | 'connector_missing' | 'fitment_conflict';
  driverConnector: string | null; passengerConnector: string | null; rearConnector: string | null;
  driverLengthIn: number | null; passengerLengthIn: number | null; rearLengthIn: number | null;
  applicationIds: string[]; configurationIds: string[];
};

function productForSku(sku: string): FitmentProduct | null {
  const pair = /^WPFP(\d{2})(\d{2})$/.exec(sku), rear = /^WPR(\d{1,2})$/.exec(sku);
  const product = {sku, category: 'wipers'};
  if (pair) {
    const first = Number(pair[1]), second = Number(pair[2]);
    if (first > 40 || second < 1 || second > 40) return null;
    return first === 0 ? {...product, frontSingle: second} : {...product, frontPair: [first, second]};
  }
  return rear && Number(rear[1]) > 0 && Number(rear[1]) <= 40 ? {...product, rearLength: Number(rear[1])} : null;
}

function emptySnapshot(product: FitmentProduct, ids: string[]): WiperConnectorSnapshot {
  return {version: 1, position: product.rearLength !== undefined ? 'rear' : product.frontSingle !== undefined ? 'front_single' : 'front_pair',
    status: 'pending', reason: ids.length ? 'fitment_unverified' : 'vehicle_not_selected',
    driverConnector: null, passengerConnector: null, rearConnector: null,
    driverLengthIn: product.frontSingle ?? product.frontPair?.[0] ?? null,
    passengerLengthIn: product.frontPair?.[1] ?? null, rearLengthIn: product.rearLength ?? null,
    applicationIds: [...new Set(ids)].sort(), configurationIds: []};
}

function connector(value: string | null): string | null {
  const code = value?.trim().toUpperCase();
  return code && code.length <= 120 && !['UNKNOWN', 'N/A', 'TBC', '-', '?'].includes(code) ? code : null;
}

function confirmedSnapshot(base: WiperConnectorSnapshot, rows: WiperEvidence[]): WiperConnectorSnapshot {
  const rear = base.position === 'rear';
  const signatures = rows.map(row => JSON.stringify(rear ? [row.rearLengthIn, connector(row.rearConnector)]
    : [row.driverLengthIn, row.passengerLengthIn, connector(row.frontConnector)]));
  if (new Set(signatures).size !== 1) return {...base, status: 'issue', reason: 'fitment_conflict'};
  const row = rows[0];
  if (!row) return base;
  const code = connector(rear ? row.rearConnector : row.frontConnector);
  return {...base, status: code ? 'selected' : 'pending', reason: code ? 'confirmed' : 'connector_missing',
    driverConnector: rear ? null : code, passengerConnector: base.position === 'front_pair' ? code : null, rearConnector: rear ? code : null,
    driverLengthIn: rear ? null : row.driverLengthIn, passengerLengthIn: base.position === 'front_pair' ? row.passengerLengthIn : null,
    rearLengthIn: rear ? row.rearLengthIn : null};
}

/** SKU and evidence must come from the server catalogue, never client adapter claims. */
export function snapshotWiperConnectors(sku: string, ids: string[], evidence: WiperEvidence[]): WiperConnectorSnapshot | null {
  const product = productForSku(sku);
  if (!product) return null;
  const base = emptySnapshot(product, ids);
  if (!base.applicationIds.length) return base;
  const rows = evidence.filter(row => base.applicationIds.includes(row.applicationId));
  const matching = rows.filter(row => wiperDecision([row.applicationId], product, [row]).status === 'fits');
  base.configurationIds = [...new Set(matching.map(row => row.configurationId))].sort();
  const decision = wiperDecision(base.applicationIds, product, rows);
  if (decision.status !== 'fits') return decision.conditions.length ? {...base, status: 'issue', reason: 'fitment_conflict'} : base;
  return confirmedSnapshot(base, matching);
}
