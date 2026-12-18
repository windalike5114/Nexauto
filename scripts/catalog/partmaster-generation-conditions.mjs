import { compact, unique } from './partmaster-filter-source.mjs';

function conditionText(source) {
  return unique(String(source.fitment_condition ?? '').split(/\s*;\s*/).map(value => value.trim()).filter(value => value
    && !/^(OE\+|QH|ATP|NTK|BORG & BECK)$/i.test(value)
    && !/^SynTec - /i.test(value)
    && !/^(Flame Retardant|High Efficiency Air Filter|Includes plastic drain plug|Long Life (Oil )?Filter|Height \d+(\.\d+)?mm)$/i.test(value))).join('; ');
}

function constructionResolution(source, app, resolutions) {
  return resolutions.find(row => row.product_type === source.product_type && row.make === source.make
    && row.models.includes(app.model) && row.series.map(compact).includes(compact(app.series).replace(/R$/, ''))
    && app.engine_codes.length === 1 && compact(row.engine_code) === app.engine_codes[0]);
}

function dateScope(condition, years) {
  const start = condition.match(/(\d{2})\/(\d{4})\s*-->/);
  const end = condition.match(/-->\s*(\d{2})\/(\d{4})/);
  if (!start && !end) return { years, condition };
  const first = start ? Number(start[2]) + (Number(start[1]) > 1 ? 1 : 0) : -Infinity;
  const last = end ? Number(end[2]) - (Number(end[1]) < 12 ? 1 : 0) : Infinity;
  return { years: years.filter(year => year >= first && year <= last),
    condition: condition.replace(/\d{2}\/\d{4}\s*-->|-->\s*\d{2}\/\d{4}/g, '').replace(/[; ,]/g, ''),
    transition_years: years.filter(year => year < first || year > last) };
}

export function generationConditions(source, app, years, resolutions = []) {
  const reasons = [];
  const scoped = dateScope(conditionText(source), years);
  const condition = scoped.condition;
  const resolution = constructionResolution(source, app, resolutions);
  const title = source.title ?? '';
  if (source.source_unverified || source.raw_item_ambiguous) reasons.push('source_item_unverified_or_ambiguous');
  if (/SUMP PLUG/i.test(title) && !/FILTER/i.test(title)) reasons.push('accessory_not_filter');
  if (/FILTER KIT/i.test(title) || /Includes\s+R\d+P\s+and/i.test(condition)) reasons.push('kit_is_not_single_filter');
  if (source.product_type === 'air_filter' && (!source.body || !app.body || source.body !== app.body)) reasons.push('air_body_or_intake_configuration_review');
  if (/VIN|Engine\s*:|HOUSING|RELIEF VALVE|\b(Auto|Manual)\b|Motorsport/i.test(condition)) reasons.push('stored_fitment_discriminator_required');
  const conditionalConstruction = /^(Cartridge(?:Oil)?(?:Filter)?|Spin[ -]?On(?:Filter)?)$/i.test(condition.replaceAll(' ', ''))
    || /where.*(?:Spin.on|Cartridge).*Required/i.test(condition);
  if (conditionalConstruction) {
    if (!resolution) reasons.push('construction_branch_requires_resolution');
    else if (!resolution.allowed_references.includes(source.normalized_value)) reasons.push('manufacturer_construction_conflict');
  } else if (condition && !reasons.length) reasons.push('source_condition_requires_review');
  return { years: scoped.years, reasons: unique(reasons), transition_years: scoped.transition_years ?? [],
    resolution_id: conditionalConstruction && resolution ? resolution.id : null };
}
