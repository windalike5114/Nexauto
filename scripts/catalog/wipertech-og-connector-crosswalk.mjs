import { ogBody } from './og-front-connector-matching.mjs';
import { resolveWiperTechPartialApplication } from './wipertech-direct-matcher.mjs';

export const USER_CONFIRMED_WIPERTECH_CONNECTORS = { WUA: '2', WTAWPB: '1', WTASP: '3' };
const valid = code => /^(?:[1-9]|1[0-7])$/.test(String(code));
const unique = values => [...new Set(values)];

export function deriveConnectorCrosswalk(types, observations) {
  return types.map(code => {
    const evidence = observations.filter(row => row.codes.includes(code) && valid(row.ogCode));
    const values = unique(evidence.map(row => String(row.ogCode)));
    const families = unique(evidence.map(row => row.family));
    const chosen = USER_CONFIRMED_WIPERTECH_CONNECTORS[code]
      ?? (values.length === 1 && families.length >= 2 ? values[0] : null);
    return { wt_code: code, og_code: chosen,
      status: USER_CONFIRMED_WIPERTECH_CONNECTORS[code] ? 'user_confirmed' : chosen ? 'unanimous_multiple_models' : 'scoped_or_unresolved',
      counts: Object.fromEntries(values.map(value => [value, evidence.filter(row => String(row.ogCode) === value).length])),
      families: families.length, evidence_ids: unique(evidence.map(row => row.id)) };
  });
}

export function mappedVehicleConnector(vehicle, crosswalk) {
  const mapped = vehicle.connectorCodes.map(code => crosswalk.get(code)?.og_code ?? null);
  if (mapped.length && mapped.every(valid) && unique(mapped).length === 1) return { code: mapped[0], basis: 'fixed_crosswalk' };
  const known = mapped.filter(valid);
  if (valid(vehicle.scopedOgCode) && known.every(code => code === String(vehicle.scopedOgCode))) {
    return { code: String(vehicle.scopedOgCode), basis: 'same_vehicle_scoped_crosswalk' };
  }
  return { code: null, basis: 'unresolved_front_code' };
}

export function resolveWipertechConnector(app, records, crosswalk) {
  const body = ogBody(app.bodyStyle);
  const compatible = records.filter(row => !row.bodyKey || (body && row.bodyKey === body));
  const decision = resolveWiperTechPartialApplication(app, compatible);
  if (decision.status !== 'published' || !decision.driverLengthIn) return { code: null, reason: decision.reason ?? 'no_front_source', decision };
  const rows = decision.supportingRows;
  const results = rows.map(row => mappedVehicleConnector(row, crosswalk));
  const values = unique(results.map(row => row.code));
  if (values.length !== 1 || !valid(values[0])) return { code: null, reason: 'source_front_codes_not_unique', decision };
  return { code: values[0], reason: decision.rule, decision, mappings: results };
}
