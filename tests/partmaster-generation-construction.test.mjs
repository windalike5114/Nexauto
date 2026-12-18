import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewGenerationConstructionBranches, reviewSourceConstructionBranches } from '../scripts/catalog/partmaster-generation-construction.mjs';

function fixture() {
  const candidates = ['R2620P', 'Z386', 'Z386ST'].map(reference => ({ application_id: 'app', product_type: 'oil_filter',
    reference_scheme: 'ryco', reference, status: 'generation_candidate', issues: [] }));
  const data = { references: [{ id: 'r1', product_type: 'oil_filter', reference_scheme: 'ryco', normalized_value: 'R2620P' },
    { id: 'r2', product_type: 'oil_filter', reference_scheme: 'ryco', normalized_value: 'Z386' }],
    products: [{ id: 'p1', sku: 'NOF1', attributes: { filter_type: 'Cartridge' } },
      { id: 'p2', sku: 'NOF2', attributes: { filter_type: 'Spin-On' } }],
    referenceLinks: [{ part_reference_id: 'r1', product_variant_id: 'p1', verification_status: 'verified', relation_type: 'exact_cross_reference' },
      { part_reference_id: 'r2', product_variant_id: 'p2', verification_status: 'verified', relation_type: 'exact_cross_reference' }] };
  return { candidates, data };
}

test('known cartridge and spin-on alternatives cannot publish as universal replacements for one application', () => {
  const { candidates, data } = fixture();
  const conflicts = reviewGenerationConstructionBranches(candidates, data);
  assert.equal(conflicts.length, 1);
  assert(candidates.every(row => row.status === 'review'));
  assert(candidates.every(row => row.issues.includes('incompatible_filter_constructions_require_housing_or_date')));
});

test('a manufacturer-resolved rejected branch does not block the accepted construction', () => {
  const { candidates, data } = fixture();
  candidates[0].status = 'review';
  assert.equal(reviewGenerationConstructionBranches(candidates, data).length, 0);
  assert.equal(candidates[1].status, 'generation_candidate');
});

test('several references of the same construction remain valid alternatives', () => {
  const { candidates, data } = fixture();
  data.products[0].attributes.filter_type = 'Spin-On';
  assert.equal(reviewGenerationConstructionBranches(candidates, data).length, 0);
  assert(candidates.every(row => row.status === 'generation_candidate'));
});

test('construction evidence must come from verified exact references and remains oil-specific', () => {
  const { candidates, data } = fixture();
  data.referenceLinks[0].verification_status = 'supplier_only';
  assert.equal(reviewGenerationConstructionBranches(candidates, data).length, 0);
  data.referenceLinks[0].verification_status = 'verified';
  for (const row of candidates) row.product_type = 'air_filter';
  assert.equal(reviewGenerationConstructionBranches(candidates, data).length, 0);
});

test('an unconditional supplier reference cannot bypass a source housing transition', () => {
  const facts = [{ source_row_id: 'old', title: 'Oil filter cartridge', source_dimensions: '', fitment_condition: '--> 09/2010' },
    { source_row_id: 'new', title: 'Oil filter spin on', source_dimensions: '', fitment_condition: '10/2010 -->' }];
  const records = facts.map(row => ({ application_id: 'app', product_type: 'oil_filter',
    source_row_id: row.source_row_id, reference: row.source_row_id, issues: [], years: row.source_row_id === 'old' ? [2009] : [2011] }));
  const candidates = [{ application_id: 'app', product_type: 'oil_filter', reference: 'unconditional-supplier',
    status: 'generation_candidate', issues: [] }];
  assert.equal(reviewSourceConstructionBranches(candidates, records, facts).length, 1);
  assert.equal(candidates[0].status, 'review');
  assert(candidates[0].issues.includes('source_construction_change_requires_housing_or_date'));
});

test('manufacturer rejection of an inapplicable source construction retains the confirmed branch', () => {
  const facts = [{ source_row_id: 'old', title: 'Oil filter cartridge', source_dimensions: '' },
    { source_row_id: 'new', title: 'Oil filter spin on', source_dimensions: '' }];
  const records = facts.map(row => ({ application_id: 'app', product_type: 'oil_filter', source_row_id: row.source_row_id,
    reference: row.source_row_id, issues: row.source_row_id === 'old' ? ['manufacturer_construction_conflict'] : [], years: [2013] }));
  const candidates = [{ application_id: 'app', product_type: 'oil_filter', status: 'generation_candidate', issues: [] }];
  assert.equal(reviewSourceConstructionBranches(candidates, records, facts).length, 0);
  assert.equal(candidates[0].status, 'generation_candidate');
});
