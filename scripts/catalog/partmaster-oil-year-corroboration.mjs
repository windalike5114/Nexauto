import { prepareSecondary, secondaryMatches } from './expand-filter-model-years-20261025.mjs';
import { compact, unique } from './partmaster-filter-source.mjs';

export function prepareOilSecondary(source) {
  return prepareSecondary(source);
}

function exactRangeIdentity(row, app) {
  const series = unique(row.seriesTokens.map(value => app.make === 'TOYOTA' ? compact(value).replace(/R$/, '') : compact(value)));
  return series.length === 1 && unique(row.engineCodes.map(compact)).length === 1;
}

export function corroborateOilYears(app, decision, secondary) {
  if (decision.safe || !decision.missing_years.length || decision.conflict_years.length
    || decision.supported_years.length < 2 || !decision.partial_references.length) return decision;
  const drive = /4WD|4X4|AWD/i.test(app.drive) ? 'awd' : /FWD/i.test(app.drive) ? 'fwd' : /RWD/i.test(app.drive) ? 'rwd' : '';
  const candidates = secondary.filter(row => secondaryMatches({ ...app, drive }, row));
  const evidence = candidates.filter(row => exactRangeIdentity(row, app));
  const safe = decision.partial_references.filter(reference => decision.missing_years.every(year =>
    evidence.some(row => row.reference === reference && year >= row.bounds.from && year <= row.bounds.to)));
  if (!safe.length) return { ...decision, secondary_rejected_combined_ranges: candidates
    .filter(row => !exactRangeIdentity(row, app)).map(row => row.cleaned_row) };
  const proof = evidence.filter(row => safe.includes(row.reference) && decision.missing_years.some(year =>
    year >= row.bounds.from && year <= row.bounds.to));
  return { ...decision, safe: true, references: safe,
    rule: 'exact_engine_primary_anchors_and_independent_exact_configuration_year_range',
    reason: 'all_missing_years_explicitly_corroborated', corroborated_years: decision.missing_years,
    missing_years: [], secondary_rows: proof,
    evidence: unique([...decision.evidence, ...proof.map(row => `Secondary|${row.cleaned_row}|${row.reference}`)]) };
}

export function secondaryLedgerRows(decision, app) {
  return (decision.secondary_rows ?? []).map(row => ({
    evidence_id: `Secondary|${row.cleaned_row}|${row.reference}`, provider: 'legacy_catalogue_secondary',
    reference: row.reference, family: app.family, make: app.make, engine_codes: row.engineCodes,
    years: Array.from({ length: Math.max(0, row.bounds.to - row.bounds.from + 1) }, (_, index) => row.bounds.from + index),
    source_file: 'oilfilter_fitment.xlsx', source_sheet: '适配明细', source_row: row.workbook_rows,
    cleaned_row: row.cleaned_row, raw_description: row.raw, bounds: row.bounds,
    blocked: null, precise_identity: true }));
}
