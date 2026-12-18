import fs from 'node:fs';
import path from 'node:path';
import { normalizeRycoV01Workbooks } from './ryco-v01-source-adapter.mjs';
import { planAllModelGenerations } from './partmaster-generation-plan.mjs';
import { legacyEvidence, writeGenerationReport } from './prepare-partmaster-all-model-generations.mjs';
import { buildGenerationPublication } from './partmaster-generation-publication.mjs';
import { writePublicationPackage } from './prepare-partmaster-generation-publication.mjs';

function sourceConfiguration(manifest) {
  return { code: manifest.source_code, name: `User supplied Ryco ${manifest.make} V01 filter workbook`,
    policy: 'RYCO_V01_EXACT_GENERATION_ENGINE_INFERENCE_V1_20261030',
    imported_by: 'scripts/catalog/prepare-ryco-v01-fitments.mjs',
    metadata: { source_file_name: manifest.file, content_sha256: manifest.sha256,
      source_adapter: 'ryco_vehicle_workbook_v01', vehicle_rows: manifest.vehicle_rows,
      workbook_models: manifest.models, no_product_vehicle_rows: manifest.no_product_vehicle_rows,
      no_result_is_not_negative_fitment_evidence: true,
      body_label_evidence: manifest.make === 'NISSAN' ? 'https://www.nissan-global.com/EN/STORIES/RELEASES/the-x-trail-25-year-journey/' : null } };
}

function virtualAfter(data, publication) {
  return { ...data, references: [...data.references, ...publication.tables.catalog_part_references],
    schemes: [...data.schemes, ...publication.tables.catalog_reference_schemes],
    referenceFits: [...data.referenceFits, ...publication.tables.vehicle_catalog_part_reference_fitments] };
}

export function prepareRycoV01(output) {
  const read = name => JSON.parse(fs.readFileSync(name, 'utf8'));
  const books = read(path.join(output, 'extracted-workbooks.json'));
  const data = read(path.join(output, 'before/catalog-snapshot.json'));
  const source = normalizeRycoV01Workbooks(books);
  const options = { resolutions: read('scripts/catalog/partmaster-generation-resolutions.json'),
    identityEvidence: read('scripts/catalog/partmaster-oil-identity-evidence.json'),
    legacyEvidence: legacyEvidence(read('outputs/ryco-filter-import-20261025/source.json'), data) };
  const result = planAllModelGenerations(source, data, options);
  const summary = writeGenerationReport(output, result, data);
  fs.writeFileSync(path.join(output, 'normalized-filter-rows.json'), JSON.stringify(source, null, 2));
  let virtual = data;
  const publications = [];
  for (const book of books) {
    const make = book.manifest.make;
    const facts = result.facts.filter(row => row.make === make);
    const directory = path.join(output, make.toLowerCase());
    const publication = buildGenerationPublication({ data: virtual, facts,
      candidates: result.candidates.filter(row => row.make === make),
      products: read(path.join(output, 'product-linking.json')).filter(row => row.make === make),
      originalRows: book.rows, manifest: [book.manifest], source: sourceConfiguration(book.manifest) });
    const counts = writePublicationPackage(directory, publication, data);
    publications.push({ make, directory, source_code: publication.source_code, source_id: publication.source_id, ...counts });
    virtual = virtualAfter(virtual, publication);
  }
  fs.writeFileSync(path.join(output, 'sources-publication-summary.json'), JSON.stringify({ summary, publications }, null, 2));
  return { summary, publications };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  console.log(JSON.stringify(prepareRycoV01(path.resolve(process.argv[2] ?? 'outputs/toyota-nissan-filter-sources-20261030')), null, 2));
}
