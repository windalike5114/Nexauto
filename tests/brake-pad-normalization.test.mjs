import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  canonicalBrakePadName,
  normalizeAxlePosition,
  normalizeBendixReference,
  prepareBrakePadNormalization,
  topStarReferenceFromBendix
} from "../scripts/catalog/normalize-brake-pad-catalog.mjs";

test("maps every Bendix DB number to the TopStar CDB supplier SKU", () => {
  assert.equal(topStarReferenceFromBendix("DB1802"), "CDB1802");
  assert.equal(topStarReferenceFromBendix("db1849"), "CDB1849W");
  assert.equal(topStarReferenceFromBendix("db1405"), "CDB1405W");
  assert.equal(topStarReferenceFromBendix("db2193"), "CDB2193W");
  assert.equal(normalizeBendixReference(" DB300 "), "DB300");
});

test("keeps NexAuto SKU canonical and both external identifiers non-primary", () => {
  const variants = new Map([["NBP1200", { id: "variant-1", product_id: "product-1" }]]);
  const prepared = prepareBrakePadNormalization([sample()], variants, "source-1", {
    identifierBrand: true,
    identifierVerification: true
  });
  assert.deepEqual(prepared.productNames, [{
    product_id: "product-1",
    sku: "NBP1200",
    name: "NBP1200 Front Brake Pad Set · 139.2 × 55.5 × 17.3 mm · Fits Toyota RAV4 (Interchangeable with DB1802)"
  }]);
  assert.deepEqual(prepared.identifiers.map((row) => [
    row.identifier_type,
    row.identifier_brand,
    row.identifier_value,
    row.is_primary
  ]), [
    ["supplier_sku", "TopStar", "CDB1802", false],
    ["cross_reference", "Bendix", "DB1802", false]
  ]);
  assert.equal(prepared.specifications[0].part_number, "NBP1200");
  assert.equal(prepared.specifications[0].axle_position, "front");
});

test("normalizes front and rear axle labels", () => {
  assert.equal(normalizeAxlePosition("Front (Axle Set - 4 Pads)"), "front");
  assert.equal(normalizeAxlePosition("Rear Axle"), "rear");
});

test("rejects identifiers outside the confirmed DB-to-CDB rule", () => {
  assert.throws(() => normalizeBendixReference("PN1524"), /Unsupported Bendix reference/);
});

test("prepares all 211 brake-pad variants without primary external identifiers", () => {
  const catalog = JSON.parse(fs.readFileSync(path.resolve("data/brake-pads/catalog.json"), "utf8"));
  const variants = new Map(catalog.map((row, index) => [row.sku, { id: `variant-${index}`, product_id: `product-${index}` }]));
  const prepared = prepareBrakePadNormalization(catalog, variants, "source-1", {
    identifierBrand: true,
    identifierVerification: true
  });
  assert.equal(prepared.productNames.length, 211);
  assert.equal(prepared.specifications.length, 211);
  assert.equal(prepared.identifiers.length, 422);
  assert.equal(prepared.identifiers.filter((row) => row.identifier_type === "supplier_sku").length, 211);
  assert.equal(prepared.identifiers.filter((row) => row.identifier_type === "cross_reference").length, 211);
  assert.equal(prepared.identifiers.filter((row) => row.is_primary).length, 0);
  assert.deepEqual(prepared.missingVariants, []);
  assert.deepEqual(prepared.invalidRows, []);
  assert.deepEqual(prepared.duplicateIdentifiers, []);
});

test("keeps brake position, dimensions and fitment between the NexAuto SKU and DB reference", () => {
  const row = sample({ sku: "NBP1201", supplierRef: "db1803", title: "DB1803 Rear Brake Pad Set · 110.3 × 37.5 × 13.8 mm · Fits Subaru Forester" });
  const title = "NBP1201 Rear Brake Pad Set · 110.3 × 37.5 × 13.8 mm · Fits Subaru Forester (Interchangeable with DB1803)";
  assert.equal(canonicalBrakePadName(row), title);
  assert.equal(canonicalBrakePadName({ ...row, title }), title);
});

function sample(overrides = {}) {
  return {
    sku: "NBP1200",
    supplierRef: "DB1802",
    title: "DB1802 Front Brake Pad Set · 139.2 × 55.5 × 17.3 mm · Fits Toyota RAV4",
    position: "Front (Axle Set - 4 Pads)",
    lengthMm: 139.2,
    widthMm: 55.5,
    thicknessMm: 17.3,
    ...overrides
  };
}
