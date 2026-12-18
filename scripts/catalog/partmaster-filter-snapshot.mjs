import fs from 'node:fs';
import path from 'node:path';
import { client, all } from './review-brake-alias-groups-20261025.mjs';

const TABLES = [
  ['makes', 'vehicle_catalog_makes', 'make_id'],
  ['models', 'vehicle_catalog_models', 'model_id'],
  ['series', 'vehicle_catalog_series', 'series_id'],
  ['variants', 'vehicle_catalog_variants', 'variant_id'],
  ['engines', 'vehicle_catalog_powertrains', 'powertrain_id'],
  ['applications', 'vehicle_catalog_applications', 'application_id'],
  ['years', 'vehicle_catalog_application_years', 'application_id'],
  ['engineCodes', 'vehicle_catalog_engine_codes', 'engine_code_id'],
  ['powertrainEngineCodes', 'vehicle_catalog_powertrain_engine_codes', 'powertrain_id'],
  ['products', 'product_variants', 'id'],
  ['identifiers', 'product_identifiers', 'id'],
  ['references', 'catalog_part_references', 'id'],
  ['referenceLinks', 'catalog_part_reference_products', 'part_reference_id'],
  ['lines', 'catalog_product_lines', 'code'],
  ['schemes', 'catalog_reference_schemes', 'product_type'],
  ['filterSpecs', 'filter_variant_specs', 'product_variant_id'],
];

async function filteredRows(db, table, column, ids, order) {
  const rows = [];
  for (let index = 0; index < ids.length; index += 80) {
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await db.from(table).select('*')
        .in(column, ids.slice(index, index + 80)).order(order)
        .order('application_id').order('position').range(offset, offset + 999);
      if (error) throw new Error(`${table}: ${error.message}`);
      rows.push(...data);
      if (data.length < 1000) break;
    }
  }
  return rows;
}

async function fetchSnapshot(output) {
  const db = client();
  const snapshot = { fetched_at: new Date().toISOString(), read_only: true };
  for (let index = 0; index < TABLES.length; index += 3) {
    await Promise.all(TABLES.slice(index, index + 3).map(async ([key, table, order]) => {
      snapshot[key] = await all(db, table, order);
      console.log(`${key}: ${snapshot[key].length}`);
    }));
  }
  const oilProducts = snapshot.products.filter(row => /^NOF\d+$/.test(row.sku)).map(row => row.id);
  const filterReferences = snapshot.references.filter(row => /filter/.test(row.product_type)).map(row => row.id);
  snapshot.fitments = await filteredRows(db, 'vehicle_catalog_product_fitments', 'product_variant_id', oilProducts, 'product_variant_id');
  snapshot.referenceFits = await filteredRows(db, 'vehicle_catalog_part_reference_fitments', 'part_reference_id', filterReferences, 'part_reference_id');
  snapshot.completed_at = new Date().toISOString();
  fs.mkdirSync(output, { recursive: true });
  fs.writeFileSync(path.join(output, 'catalog-snapshot.json'), JSON.stringify(snapshot));
  console.log(JSON.stringify({ completed_at: snapshot.completed_at, fitments: snapshot.fitments.length, referenceFits: snapshot.referenceFits.length }));
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  await fetchSnapshot(path.resolve(process.argv[2] ?? 'outputs/partmaster-filters-20261030'));
}
