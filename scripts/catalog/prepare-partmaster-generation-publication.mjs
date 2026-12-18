import fs from 'node:fs';
import path from 'node:path';
import { digest } from './partmaster-filter-source.mjs';
import { buildGenerationPublication } from './partmaster-generation-publication.mjs';
import { insertPublicationSql, publicationGuardSql, rollbackPublicationSql } from './partmaster-generation-publication-sql.mjs';

export function writePublicationPackage(output, plan, data) {
  const sql = path.join(output, 'sql');
  fs.mkdirSync(sql, { recursive: true });
  const files = [];
  const writeSql = (name, text) => {
    fs.writeFileSync(path.join(sql, name), text);
    return { file: `sql/${name}`, characters: text.length, sha256: digest(text) };
  };
  writeSql('000-guard.sql', publicationGuardSql(plan, data));
  let number = 1;
  for (const [table, rows] of Object.entries(plan.tables)) {
    const size = table === 'vehicle_catalog_product_fitments' ? Math.max(1, rows.length) : 100;
    for (let from = 0; from < rows.length; from += size) {
      const values = rows.slice(from, from + size);
      files.push({ table, rows: values.length, ...writeSql(`${String(number++).padStart(3, '0')}-${table}.sql`,
        insertPublicationSql(table, values, plan.before_products)) });
    }
  }
  writeSql('rollback.sql', rollbackPublicationSql(plan));
  const write = (name, value) => fs.writeFileSync(path.join(output, name), JSON.stringify(value, null, 2));
  write('publication-plan.json', plan);
  write('publication-manifest.json', { source_code: plan.source_code, source_id: plan.source_id, applied: false,
    snapshot_at: plan.snapshot_at, source_hash: plan.source_hash, snapshot_hash: plan.snapshot_hash,
    tables: Object.fromEntries(Object.entries(plan.tables).map(([table, rows]) => [table, rows.length])),
    published_references: plan.tables.vehicle_catalog_part_reference_fitments.filter(row => row.fitment_status === 'published').length,
    review_references: plan.tables.vehicle_catalog_part_reference_fitments.filter(row => row.fitment_status === 'review').length,
    before_product_rows: plan.before_products.length, files });
  write('backup-before-publication.json', { captured_at: data.completed_at, source_registry_preimage: [],
    source_owned_batches_preimage: [], source_owned_records_preimage: [], source_owned_fitments_preimage: [],
    before_products: plan.before_products, preimage_snapshot: 'catalog-snapshot.json',
    schema_backup: 'before-registry.json', new_reference_ids: plan.tables.catalog_part_references.map(row => row.id),
    new_schemes: plan.tables.catalog_reference_schemes.map(row => ({ product_type: row.product_type, code: row.code })) });
  return { files: files.length, table_rows: Object.fromEntries(Object.entries(plan.tables).map(([table, rows]) => [table, rows.length])),
    published_references: plan.tables.vehicle_catalog_part_reference_fitments.filter(row => row.fitment_status === 'published').length,
    before_products: plan.before_products.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const output = path.resolve(process.argv[2] ?? 'outputs/partmaster-generation-apply-20261030');
  const read = name => JSON.parse(fs.readFileSync(name, 'utf8'));
  const data = read(path.join(output, 'catalog-snapshot.json'));
  const registry = read(path.join(output, 'before-registry.json'));
  if (registry.partmaster_sources.length) throw new Error('Existing Partmaster source requires reconciliation before a new import');
  const plan = buildGenerationPublication({ data, facts: read(path.join(output, 'source-generation-facts.json')),
    candidates: read(path.join(output, 'application-reference-generations.json')),
    products: read(path.join(output, 'product-linking.json')),
    originalRows: read('outputs/partmaster-filters-20261030/source-rows.json'),
    manifest: read('outputs/partmaster-filters-20261030/source-manifest.json') });
  console.log(JSON.stringify(writePublicationPackage(output, plan, data), null, 2));
}
