import { compact, groupBy, unique } from './partmaster-filter-source.mjs';
import { chassisMatches, enrichApplications } from './partmaster-filter-matching.mjs';
import { familyResolver, oilFamily } from './partmaster-oil-evidence.mjs';
import { sameGenerationChassis, strictChassisMatch } from './vehicle-chassis-identity.mjs';

export const GENERATION_FILTER_TYPES = ['oil_filter', 'air_filter'];

export function sourceVehicleKey(source) {
  const base = [source.make, source.model, source.model_year, source.chassis.join('/'), source.engine_code, source.body].join('|');
  return source.source_configuration_key ? `${base}|${source.source_configuration_key}` : base;
}

export function generationContext(data) {
  const applications = enrichApplications(data).map(app => ({ ...app, family: oilFamily(app.make, app.model),
    engine_codes: app.engine_codes.length ? app.engine_codes : [app.raw_engine_code].filter(Boolean) }));
  return { applications, resolveFamily: familyResolver(applications),
    engines: groupBy(applications.flatMap(app => app.engine_codes.map(code => ({ ...app, indexed_engine: code }))),
      app => `${app.make}|${app.indexed_engine}`) };
}

const seriesKey = (make, value) => make === 'TOYOTA' ? compact(value).replace(/R$/, '') : compact(value);

export function sourceEngineCodes(source) {
  const parenthetical = String(source.engine ?? '').match(/\b(?:PET|DIE)\s+[A-Z0-9.-]+\s*\(([A-Z0-9.-]{2,12})\)/i)?.[1];
  return unique([source.engine_code, parenthetical ? compact(parenthetical) : null].filter(Boolean));
}

function exactChassis(source, app) {
  return chassisMatches(source.make, source.chassis, app.series)
    || strictChassisMatch(app.series, source.chassis_original ?? '');
}

function boundedChassis(source, app) {
  return app.family === oilFamily(source.make, source.model)
    && source.chassis.some(code => sameGenerationChassis(app.series, code));
}

function physicalCandidates(source, context) {
  return [...new Map(sourceEngineCodes(source).flatMap(code => context.engines.get(`${source.make}|${code}`) ?? [])
    .map(app => [app.application_id, app])).values()].filter(app => app.engine_codes.length === 1
      && (!source.displacement_cc || !app.displacement_cc || Math.abs(source.displacement_cc - app.displacement_cc) <= 110));
}

export function matchGeneration(source, context) {
  if (!source.engine_code) return { matches: [], nearby: [], reason: 'missing_engine_code' };
  const family = oilFamily(source.make, source.model);
  const engines = physicalCandidates(source, context);
  const compatible = engines.filter(app => app.years.includes(source.model_year));
  const exact = compatible.filter(app => exactChassis(source, app));
  const bounded = compatible.filter(app => boundedChassis(source, app));
  const adjacent = engines.filter(app => app.family === family && (exactChassis(source, app) || boundedChassis(source, app))
    && !app.years.includes(source.model_year) && app.years.some(year => Math.abs(year - source.model_year) === 1));
  if (exact.length) return { matches: [...new Map([...exact, ...bounded, ...adjacent]
    .map(app => [app.application_id, app])).values()], nearby: [], method: 'exact_chassis_engine_generation' };
  if (bounded.length) return { matches: [...bounded, ...adjacent], nearby: [], method: 'family_scoped_detailed_chassis_engine_generation' };
  if (adjacent.length) return { matches: adjacent, nearby: [], method: 'adjacent_sample_year_same_generation' };
  const peers = compatible.filter(app => app.family === family);
  const codes = unique(peers.map(app => seriesKey(app.make, app.series)));
  const sourceConfirmed = source.body_evidence?.startsWith('query_description') && source.chassis.length > 0;
  if (codes.length === 1 && !sourceConfirmed) return { matches: peers, nearby: [],
    method: 'unique_catalogue_generation_at_sample_year', identity_review: true };
  return { matches: [], nearby: peers.map(app => app.application_id), reason: !engines.length
    ? 'engine_not_in_catalogue' : !peers.length ? 'model_engine_sample_year_not_in_catalogue'
      : sourceConfirmed ? 'confirmed_source_chassis_disagrees' : 'generation_identity_ambiguous' };
}

export function inclusiveGenerationYears(source, applications, currentYear = 2026) {
  const first = source.production_from ? Number(source.production_from.split('/').at(-1)) : null;
  const last = source.production_from ? Math.min(currentYear,
    source.production_to ? Number(source.production_to.split('/').at(-1)) : currentYear) : null;
  if (first !== null) return Array.from({ length: Math.max(0, last - first + 1) }, (_, index) => first + index);
  const years = unique(applications.flatMap(app => app.years)).sort((a, b) => a - b);
  return years.length ? years : [source.model_year].filter(Boolean);
}
