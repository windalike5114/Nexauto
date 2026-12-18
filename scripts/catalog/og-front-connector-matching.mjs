import { canonicalModelKey } from './wipertech-direct-matcher.mjs';

const unique = values => [...new Set(values)];
const compact = value => String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

export function ogBody(value) {
  const text = String(value ?? '').toLowerCase();
  if (/convertible|cabrio|roadster/.test(text)) return 'convertible';
  if (/wagon|estate|touring|variant/.test(text)) return 'wagon';
  if (/hatch|sportback|liftback|compact/.test(text)) return 'hatchback';
  if (/sedan|saloon/.test(text)) return 'sedan';
  if (/coupe|coupé/.test(text)) return 'coupe';
  if (/suv/.test(text)) return 'suv';
  if (/van|mpv|bus/.test(text)) return 'van';
  if (/cab|pickup|utility|ute/.test(text)) return 'ute';
  return '';
}

function sourceCodes(value) {
  return String(value ?? '').split(/[\s,;/]+/).map(compact).filter(Boolean);
}

function codeMatches(app, source) {
  return sourceCodes(source.chassis).includes(compact(app.series));
}

function decision(rows, rule) {
  const codes = unique(rows.map(row => String(row.connector)));
  if (codes.includes('18')) return { status: 'unresolved', reason: 'excluded_type_18', rows };
  if (codes.some(code => !/^(?:[1-9]|1[0-7])$/.test(code))) {
    return { status: 'unresolved', reason: 'invalid_source_type', rows };
  }
  if (codes.length !== 1) return { status: 'unresolved', reason: 'multiple_og_connector_types', rows };
  return { status: 'matched', code: codes[0], rule, rows };
}

export function matchOgFrontConnector(app, sources) {
  const model = canonicalModelKey(app.make, app.model);
  const body = ogBody(app.body_style);
  const family = sources.filter(row => row.modelKeys.includes(model));
  const compatible = family.filter(row => !row.body || (body && row.body === body));
  const exact = compatible.filter(row => codeMatches(app, row));
  if (exact.length) return decision(exact, 'exact_chassis_body_all_application_years');
  const candidates = compatible.filter(row => !row.chassis);
  if (!app.years.length) return { status: 'unresolved', reason: 'missing_application_years', rows: [] };
  const rows = new Map();
  for (const year of app.years) {
    const selected = candidates.filter(row => year >= row.from && year <= row.to);
    if (!selected.length) return { status: 'unresolved', reason: 'incomplete_source_years', rows: [...rows.values()] };
    for (const row of selected) rows.set(row.row, row);
  }
  // An unqualified model row cannot override a different contemporary chassis branch.
  for (const row of compatible.filter(row => row.chassis)) {
    if (app.years.some(year => year >= row.from && year <= row.to)) rows.set(row.row, row);
  }
  return decision([...rows.values()], 'unique_model_body_type_every_application_year');
}
