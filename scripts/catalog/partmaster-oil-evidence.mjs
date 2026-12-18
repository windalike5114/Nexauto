import { DEFAULT_POPULAR_VEHICLE_GROUPS, buildPopularAliasIndex } from './popular-vehicle-models.mjs';
import { canonicalModelKey } from './wipertech-direct-matcher.mjs';
import { groupBy, unique } from './partmaster-filter-source.mjs';
import { chassisMatches } from './partmaster-filter-matching.mjs';
import { prepareSource } from './expand-ryco-filter-knowledge-20261025.mjs';

const aliases = buildPopularAliasIndex(DEFAULT_POPULAR_VEHICLE_GROUPS);

export function oilFamily(make, model) {
  const normalizedModel = make === 'MAZDA' ? String(model).replace(/^MAZDA\s*/i, '') : model;
  const key = canonicalModelKey(make, normalizedModel);
  return aliases.get(key)?.id ?? key;
}

export function familyResolver(apps) {
  const peers = groupBy(apps.flatMap(app => app.engine_codes.map(code => ({ ...app, code }))),
    app => `${app.make}|${app.code}`);
  return source => {
    const original = oilFamily(source.make, source.model);
    const enginePeers = peers.get(`${source.make}|${source.engine_code}`) ?? [];
    if (enginePeers.some(app => app.family === original)) return { family: original, rule: 'maintained_model_family' };
    const exact = enginePeers.filter(app => chassisMatches(source.make, source.chassis, app.series)
      && app.years.includes(source.model_year)
      && (!source.displacement_cc || !app.displacement_cc || Math.abs(source.displacement_cc - app.displacement_cc) <= 110));
    const families = unique(exact.map(app => app.family));
    return families.length === 1
      ? { family: families[0], rule: 'unique_family_from_exact_engine_chassis_year' }
      : { family: original, rule: 'source_family_unresolved', candidate_families: families };
  };
}

function dateParts(value) {
  const parts = String(value).split('/').map(Number);
  return parts.length === 2 ? { year: parts[1], month: parts[0] } : { year: parts[0], month: null };
}

export function productionYears(source, currentYear = 2026) {
  if (!source.production_from) return [source.model_year].filter(Boolean);
  const start = dateParts(source.production_from);
  const end = source.production_to ? dateParts(source.production_to) : { year: currentYear, month: null };
  const first = start.year + (start.month && start.month > 1 ? 1 : 0);
  const last = Math.min(currentYear, end.year - (end.month && end.month < 12 ? 1 : 0));
  return Array.from({ length: Math.max(0, last - first + 1) }, (_, index) => first + index);
}

function cleanCondition(source) {
  return unique(String(source.fitment_condition ?? '').split(/\s*;\s*/).filter(value => value
    && !/^SynTec - (Performance Oil Filter|High Efficiency Filter)$/i.test(value)
    && !/^(Includes (plastic drain plug|sump plug washer)|Long Life (Oil )?Filter)$/i.test(value))).join('; ');
}

export function conditionScope(source, years) {
  const condition = cleanCondition(source);
  const title = source.title ?? '';
  if (source.source_unverified || source.raw_item_ambiguous || !source.raw_file) return { years, blocked: 'source_not_verified' };
  if (/SUMP PLUG/i.test(title) && !/FILTER/i.test(title)) return { years, blocked: 'accessory_not_filter' };
  if (/FILTER KIT/i.test(title) || /Includes\s+R\d+P\s+and/i.test(condition)) return { years, blocked: 'kit_is_not_single_filter' };
  if (/VIN|Engine\s*:|HOUSING|RELIEF VALVE|\b(Auto|Manual)\b/i.test(condition)
    || /SUITS?\s+(?:UFI|HENGST|METAL|PLASTIC)\s+HOUSING/i.test(title)) return { years, blocked: 'stored_discriminator_required' };
  if (/^(Cartridge(?: Oil)?(?: Filter)?|Spin[ -]?On(?: Filter)?)$/i.test(condition)) return { years, blocked: 'construction_branch_requires_target_field' };
  if (/where\s+(?:A\s+)?(?:Spin.on|Cartridge)\s+Filter\s+Is\s+Required/i.test(condition)) return { years, blocked: 'construction_branch_requires_target_field' };
  const start = condition.match(/(\d{2})\/(\d{4})\s*-->/);
  const end = condition.match(/-->\s*(\d{2})\/(\d{4})/);
  if (start || end) {
    const remainder = condition.replace(/\d{2}\/\d{4}\s*-->|-->\s*\d{2}\/\d{4}/g, '').replace(/[; ,]/g, '');
    if (remainder) return { years, blocked: 'unresolved_date_and_other_condition' };
    const first = start ? Number(start[2]) + (Number(start[1]) > 1 ? 1 : 0) : -Infinity;
    const last = end ? Number(end[2]) - (Number(end[1]) < 12 ? 1 : 0) : Infinity;
    return { years: years.filter(year => year >= first && year <= last), blocked: null, condition_rule: 'explicit_full_year_date_branch' };
  }
  return { years, blocked: condition ? 'unresolved_source_condition' : null };
}

function partmasterEvidence(source, resolve) {
  const family = resolve(source);
  const scope = conditionScope(source, productionYears(source));
  return { evidence_id: source.source_row_id, provider: 'Partmaster', family: family.family,
    family_rule: family.rule, make: source.make, model: source.model, engine_codes: [source.engine_code],
    family_candidates: family.candidate_families ?? [],
    displacement_cc: source.displacement_cc, years: scope.years, blocked: scope.blocked,
    reference: source.normalized_value, series: source.chassis, body: source.body,
    drive: source.drive, precise_identity: source.body_evidence === 'query_description',
    config_key: `Partmaster|${family.family}|${source.engine_code}|${source.partmaster_vehicle_id || source.model}`,
    source_file: source.source_file, source_sheet: source.source_sheet, source_row: source.source_row,
    raw_file: source.raw_file, raw_record: source.raw_record, raw_items: source.raw_items,
    production_from: source.production_from, production_to: source.production_to,
    year_evidence: source.production_from ? 'selected_vehicle_application_production_range' : 'explicit_sample_year_only',
    source_dimensions: source.source_dimensions, title: source.title, condition: source.fitment_condition,
    source_reference_scheme: source.reference_scheme };
}

function rycoEvidence(row) {
  return { evidence_id: `Ryco|${row.file}|${row.sheet}|${row.row}`, provider: 'Ryco',
    family: oilFamily(row.make, row.model), make: row.make, model: row.model,
    engine_codes: row.resolvedCodes ?? [row.engineCode], displacement_cc: row.displacement,
    years: Array.from({ length: Math.max(0, row.to - row.from + 1) }, (_, index) => row.from + index),
    blocked: row.inferred ? 'inferred_source_year' : null, reference: row.reference,
    series: row.seriesTokens, body: row.body, drive: row.drive, precise_identity: true,
    config_key: ['Ryco', row.file, row.year, row.series, row.engine, row.vehicle].join('|'),
    source_file: row.file, source_sheet: row.sheet, source_row: row.row,
    year_evidence: 'explicit_catalogue_year', source_reference_scheme: 'ryco' };
}

export function prepareOilEvidence(partmasterRows, rycoSource, apps) {
  const resolve = familyResolver(apps);
  const partmaster = partmasterRows.filter(row => row.product_type === 'oil_filter'
    && row.reference_scheme === 'ryco').map(row => partmasterEvidence(row, resolve));
  const legacyApps = apps.map(app => ({ ...app, drive: /4WD|4X4|AWD/i.test(app.drive) ? 'awd'
    : /FWD/i.test(app.drive) ? 'fwd' : /RWD/i.test(app.drive) ? 'rwd' : '' }));
  const ryco = prepareSource(rycoSource, legacyApps).filter(row => row.type === 'oil_filter').map(rycoEvidence);
  return { partmaster, ryco, rows: [...partmaster, ...ryco].filter(row => row.engine_codes.some(Boolean)) };
}
