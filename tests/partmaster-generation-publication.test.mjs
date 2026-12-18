import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGenerationPublication, publicationId } from '../scripts/catalog/partmaster-generation-publication.mjs';
import { insertPublicationSql, rollbackPublicationSql } from '../scripts/catalog/partmaster-generation-publication-sql.mjs';

function fixture() {
  const fact = { source_row_id: 'pm-1', source_file: 'catalog.xlsx', source_sheet: 'oil', source_row: 2,
    product_type: 'oil_filter', reference_scheme: 'ryco', normalized_value: 'Z386', reference_value: 'Z386',
    reference_brand: 'Ryco', title: 'Oil filter', issues: [], model_year: 2013, inferred_years: [2012, 2014] };
  const candidate = { application_id: 'app', product_type: 'oil_filter', reference_scheme: 'ryco', reference: 'Z386',
    status: 'generation_candidate', full_application_scope: true, proof_ids: ['pm-1'],
    years: [2012, 2013, 2014], observed_years: [2013], inferred_years: [2012, 2014],
    application_years: [2012, 2013, 2014], issues: [], identity_methods: ['exact_chassis_engine_generation'] };
  return { facts: [fact], candidates: [candidate], products: [], originalRows: [], manifest: [],
    data: { completed_at: '2026-10-30', references: [], schemes: [], referenceFits: [], fitments: [] } };
}

test('publication retains source facts and publishes approved complete generation knowledge without stock', () => {
  const input = fixture();
  const before = structuredClone(input);
  const plan = buildGenerationPublication(input);
  assert.equal(plan.tables.catalog_source_records.length, 1);
  assert.equal(plan.tables.catalog_part_references.length, 1);
  assert.equal(plan.tables.vehicle_catalog_part_reference_fitments[0].fitment_status, 'published');
  assert.equal(plan.tables.vehicle_catalog_product_fitments.length, 0);
  assert.deepEqual(input, before);
});

test('partial years and unresolved conditions stay review and do not become universal knowledge', () => {
  const input = fixture();
  input.candidates[0].full_application_scope = false;
  assert.equal(buildGenerationPublication(input).tables.vehicle_catalog_part_reference_fitments[0].fitment_status, 'review');
  input.candidates[0].full_application_scope = true;
  input.candidates[0].status = 'review';
  assert.equal(buildGenerationPublication(input).tables.vehicle_catalog_part_reference_fitments[0].fitment_status, 'review');
});

test('existing published references are not duplicated and rejected references are not bypassed', () => {
  const input = fixture();
  input.data.references = [{ id: 'ref', product_type: 'oil_filter', reference_scheme: 'ryco', normalized_value: 'Z386' }];
  input.data.referenceFits = [{ application_id: 'app', part_reference_id: 'ref', fitment_status: 'published' }];
  assert.equal(buildGenerationPublication(input).tables.vehicle_catalog_part_reference_fitments.length, 0);
  input.data.referenceFits[0].fitment_status = 'rejected';
  assert.equal(buildGenerationPublication(input).tables.vehicle_catalog_part_reference_fitments[0].fitment_status, 'review');
});

test('nonfilter accessories keep a skipped source record but cannot create oil references', () => {
  const input = fixture();
  input.facts[0].title = 'SUMP PLUG';
  const plan = buildGenerationPublication(input);
  assert.equal(plan.tables.catalog_source_records[0].parse_status, 'skipped');
  assert.equal(plan.tables.catalog_part_references.length, 0);
  assert.equal(plan.tables.vehicle_catalog_part_reference_fitments.length, 0);
});

test('publication rejects other product lines and uses stable identities', () => {
  const input = fixture();
  input.facts[0].product_type = 'cabin_filter';
  assert.throws(() => buildGenerationPublication(input), /Only oil and air/);
  assert.equal(publicationId('source'), publicationId('source'));
  assert.notEqual(publicationId('source'), publicationId('record'));
});

test('SQL safely quotes catalogue strings and verifies persisted rows within each transaction', () => {
  const rows = [{ id: publicationId('source'), name: "O'Brien'); delete from products; --", code: 'test' }];
  const sql = insertPublicationSql('catalog_data_sources', rows);
  assert(sql.includes("O''Brien''); delete from products; --"));
  assert(sql.startsWith('begin;'));
  assert(sql.includes('to_jsonb(actual) @> expected'));
  assert(sql.includes('actual."id" = (expected->>\'id\')::uuid'));
  assert(sql.includes('do nothing'));
  assert.throws(() => insertPublicationSql('orders', rows), /Unsupported/);
});

test('rollback deletes only the source-owned fitments and inserted reference identities', () => {
  const plan = buildGenerationPublication(fixture());
  const sql = rollbackPublicationSql(plan);
  assert(sql.includes(`data_source_id='${plan.source_id}'::uuid`));
  assert(sql.includes(plan.tables.catalog_part_references[0].id));
  assert(!sql.includes('truncate'));
  assert(!sql.includes('delete from public.vehicle_catalog_applications'));
});
