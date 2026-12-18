import { bodyType, chassisTokens, compact, engineCode, longIdentity, unique } from './partmaster-filter-source.mjs';
import { sourceEngineCodes } from './partmaster-generation-identity.mjs';
import { oilFamily } from './partmaster-oil-evidence.mjs';
import { sameGenerationChassis } from './vehicle-chassis-identity.mjs';

function sourceChassisAgree(source, tokens) {
  return tokens.some(token => source.chassis.some(code => sameGenerationChassis(token, code)
    || sameGenerationChassis(code, token)));
}

function replayDetails(source, replays) {
  const aliases = sourceEngineCodes(source);
  return replays.filter(row => compact(row.query?.make) === compact(source.make)
    && oilFamily(source.make, row.query?.model) === oilFamily(source.make, source.model)
    && Number(row.query?.year) === source.model_year).flatMap(row => row.details ?? []).filter(detail => detail && typeof detail === 'object'
      && compact(detail.Make) === compact(source.make) && aliases.includes(engineCode(detail.Engine))
      && sourceChassisAgree(source, chassisTokens(detail.SeriesChassis)));
}

function applyReplay(source, replays) {
  const details = replayDetails(source, replays);
  const identities = details.map(detail => longIdentity(detail.VehicleLongDescription)).filter(Boolean);
  const ranges = unique(identities.map(row => `${row.production_from}|${row.production_to}`));
  const bodies = unique(details.map(detail => bodyType(detail.Body)).filter(Boolean));
  if (!details.length || identities.length !== details.length || ranges.length !== 1 || bodies.length !== 1) return source;
  return { ...source, chassis: unique(details.flatMap(detail => chassisTokens(detail.SeriesChassis))),
    body: bodies[0], body_evidence: 'query_description_consensus', production_from: identities[0].production_from,
    production_to: identities[0].production_to, identity_origin: 'saved_partmaster_same_generation_consensus',
    replay_vehicle_ids: unique(details.map(detail => String(detail.VehicleId))),
    replay_identity_descriptions: unique(details.map(detail => detail.VehicleLongDescription)),
    identity_changes: unique([...(source.identity_changes ?? []), 'same_generation_replay_consensus']) };
}

function applySelectors(source, selectors) {
  const aliases = sourceEngineCodes(source);
  const matches = selectors.filter(row => row.make === source.make && oilFamily(row.make, row.model) === oilFamily(source.make, source.model)
    && aliases.includes(row.engine_code) && Math.abs(row.model_year - source.model_year) <= 1
    && sourceChassisAgree(source, row.chassis));
  const bodies = unique(matches.map(row => row.body).filter(Boolean));
  const body = !source.body_evidence?.startsWith('query_description') && bodies.length === 1 ? bodies[0] : source.body;
  return { ...source, body, body_evidence: body !== source.body ? 'user_workbook_vehicle_identity' : source.body_evidence,
    identity_selector_proof_ids: unique(matches.map(row => row.source_row_id)),
    identity_selector_years: unique(matches.map(row => row.model_year)).sort((a, b) => a - b),
    identity_changes: unique([...(source.identity_changes ?? []), ...(body !== source.body ? ['selector_body_label_reconciliation'] : [])]) };
}

function resolvedBody(source, resolutions) {
  const resolution = resolutions.find(row => row.make === source.make && row.models.includes(source.model)
    && row.engine_code === source.engine_code && row.original_body === bodyType(source.body_original)
    && source.chassis.some(code => row.chassis.includes(code)));
  if (!resolution) return source;
  return { ...source, body: resolution.body, body_evidence: 'manufacturer_corroborated_original_workbook',
    body_resolution_id: resolution.id, body_resolution_url: resolution.source_url,
    body_before_resolution: source.body, identity_changes: unique([...(source.identity_changes ?? []), resolution.id]) };
}

export function enrichGenerationSourceEvidence(rows, replays, selectors, bodyResolutions = []) {
  return rows.map(row => resolvedBody(applySelectors(applyReplay(row, replays), selectors), bodyResolutions));
}
