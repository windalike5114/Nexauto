import { digest } from './partmaster-filter-source.mjs';

const KEYS = { catalog_data_sources: ['id'], catalog_reference_schemes: ['product_type', 'code'],
  catalog_part_references: ['id'], catalog_import_batches: ['id'], catalog_source_records: ['id'],
  vehicle_catalog_part_reference_fitments: ['application_id', 'part_reference_id', 'position', 'data_source_id'],
  vehicle_catalog_product_fitments: ['application_id', 'product_variant_id', 'position'] };
const quote = value => `'${JSON.stringify(value).replaceAll("'", "''")}'::jsonb`;

function indexedKeys(table) {
  const uuid = new Set(['id', 'part_reference_id', 'data_source_id', 'product_variant_id']);
  return KEYS[table].map(key => `actual."${key}" = (expected->>'${key}')${uuid.has(key) ? '::uuid' : ''}`).join(' and ');
}

function jsonKeyEquality(table, left, right) {
  return KEYS[table].map(key => `${left}->>'${key}' = ${right}->>'${key}'`).join(' and ');
}

function productUpdate(before) {
  const fields = ['application_id', 'product_variant_id', 'position', 'fitment_status', 'source', 'notes'];
  const expected = before.map(row => Object.fromEntries(fields.map(field => [field, row[field] ?? null])));
  return `do update set fitment_status=excluded.fitment_status,source=excluded.source,notes=excluded.notes
    where vehicle_catalog_product_fitments.fitment_status in ('draft','review') and exists (
      select 1 from jsonb_array_elements(${quote(expected)}) old
      where to_jsonb(vehicle_catalog_product_fitments) @> old)`;
}

export function insertPublicationSql(table, rows, before = []) {
  if (!KEYS[table]) throw new Error('Unsupported publication table');
  if (!rows.length) throw new Error('Empty publication chunk');
  const columns = Object.keys(rows[0]);
  if (rows.some(row => Object.keys(row).join('|') !== columns.join('|'))) throw new Error('Inconsistent row columns');
  const payload = quote(rows);
  const tag = `$nexauto_${digest([table, rows]).slice(0, 16)}$`;
  const conflict = table === 'vehicle_catalog_product_fitments' ? productUpdate(before) : 'do nothing';
  return `begin;
set local lock_timeout='5s';
set local statement_timeout='60s';
set local standard_conforming_strings=on;
do ${tag}
declare planned jsonb := ${payload}; verified integer;
begin
  insert into public.${table} (${columns.map(column => `"${column}"`).join(',')})
  select ${columns.map(column => `incoming."${column}"`).join(',')}
  from jsonb_populate_recordset(null::public.${table},planned) incoming
  on conflict (${KEYS[table].map(key => `"${key}"`).join(',')}) ${conflict};
  select count(*) into verified from jsonb_array_elements(planned) expected
  where exists(select 1 from public.${table} actual where ${indexedKeys(table)} and to_jsonb(actual) @> expected);
  if verified <> jsonb_array_length(planned) then raise exception 'Publication precondition/readback failed for ${table}'; end if;
end ${tag};
commit;
select '${table}' as table_name,${rows.length} as verified_rows;`;
}

export function rollbackPublicationSql(plan) {
  const source = `'${plan.source_id}'::uuid`;
  const products = plan.tables.vehicle_catalog_product_fitments;
  const before = plan.before_products;
  const beforeKeys = new Set(before.map(row => `${row.application_id}|${row.product_variant_id}|${row.position}`));
  const inserted = products.filter(row => !beforeKeys.has(`${row.application_id}|${row.product_variant_id}|${row.position}`));
  const removeProducts = inserted.length ? `delete from public.vehicle_catalog_product_fitments actual
    using jsonb_array_elements(${quote(inserted)}) expected
    where to_jsonb(actual) @> expected;` : '';
  const restore = before.length ? `update public.vehicle_catalog_product_fitments actual
    set fitment_status=old.fitment_status,source=old.source,notes=old.notes
    from jsonb_populate_recordset(null::public.vehicle_catalog_product_fitments,${quote(before)}) old
    where actual.application_id=old.application_id and actual.product_variant_id=old.product_variant_id
      and actual.position=old.position and exists(select 1 from jsonb_array_elements(${quote(products)}) expected
        where to_jsonb(actual) @> expected);` : '';
  const refs = plan.tables.catalog_part_references.map(row => row.id);
  const schemes = plan.tables.catalog_reference_schemes;
  return `begin;
${removeProducts}
${restore}
delete from public.vehicle_catalog_part_reference_fitments where data_source_id=${source};
delete from public.catalog_import_batches where data_source_id=${source};
delete from public.catalog_part_references where id in (select value::uuid from jsonb_array_elements_text(${quote(refs)}));
delete from public.catalog_reference_schemes actual using jsonb_array_elements(${quote(schemes)}) expected
  where ${jsonKeyEquality('catalog_reference_schemes', 'to_jsonb(actual)', 'expected')};
delete from public.catalog_data_sources where id=${source};
commit;
select 'rolled_back' as status;`;
}

export function publicationGuardSql(plan, data) {
  const ids = new Set(plan.tables.vehicle_catalog_part_reference_fitments.map(row => row.application_id));
  const target = data.applications.filter(row => ids.has(row.application_id)).map(row => ({ application_id: row.application_id,
    model_id: row.model_id, series_id: row.series_id, variant_id: row.variant_id, powertrain_id: row.powertrain_id,
    years: data.years.filter(year => year.application_id === row.application_id).map(year => year.model_year).sort((a, b) => a - b) }));
  return `do $guard$
begin
if exists(select 1 from jsonb_array_elements(${quote(target)}) expected
  left join public.vehicle_catalog_applications actual on actual.application_id=expected->>'application_id'
  where actual.status is distinct from 'active'
    or not(to_jsonb(actual) @> (expected-'years'))
    or (select coalesce(jsonb_agg(model_year order by model_year),'[]'::jsonb)
      from public.vehicle_catalog_application_years where application_id=actual.application_id) <> expected->'years')
then raise exception 'Vehicle catalogue changed since backup'; end if;
if exists(select 1 from public.catalog_data_sources where code='${plan.source_code}')
then raise exception 'Publication source already exists; reconcile before rerun'; end if;
end $guard$;
select 'preconditions_verified' as status;`;
}
