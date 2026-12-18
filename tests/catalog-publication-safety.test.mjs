import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { cataloguePriceLabel, catalogueComparePriceLabel } from '../src/interface/catalogue/index.ts';

const migration = readFileSync("supabase/migrations/20261020_catalog_publication_safety.sql", "utf8");
const catalogQuery = readFileSync("src/infrastructure/storefront-read/products.ts", "utf8");
const checkoutRepository = readFileSync("lib/infrastructure/supabase/checkout-product.repository.ts", "utf8");
const productContent = readFileSync("components/product-detail-content.tsx", "utf8");
const wiperPage = readFileSync("app/wipers/[sku]/page.tsx", "utf8");
const wiperQuery = readFileSync("src/infrastructure/storefront-read/wipers.ts", "utf8");
const homePage = readFileSync("app/page.tsx", "utf8");

test("generated catalogue records default to non-purchasable lifecycle states", () => {
  assert.match(migration, /visibility_status text not null default 'internal'/);
  assert.match(migration, /content_status text not null default 'generated'/);
  assert.match(migration, /commerce_status text not null default 'catalog_only'/);
  assert.match(migration, /checkout_enabled boolean not null default false/);
});

test("database constraints prevent checkout before explicit approval", () => {
  assert.match(migration, /products_checkout_state_check/);
  assert.match(migration, /wiper_sets_checkout_state_check/);
  assert.match(migration, /content_status = 'approved'/);
  assert.match(migration, /commerce_status = 'active'/);
  assert.match(migration, /checkout_enabled = true/);
});

test("standard product checkout uses the fail-closed eligibility view", () => {
  assert.match(migration, /checkout_eligible_product_variants/);
  assert.match(catalogQuery, /\.from\("checkout_eligible_product_variants"\)/);
  assert.doesNotMatch(catalogQuery, /\.from\("product_variants"\)[\s\S]{0,180}products\(name,category_slug\)/);
});

test("catalog-only pages render a preview instead of purchase controls", () => {
  assert.match(productContent, /product\.purchasable\s*&&\s*!hasFitmentEnquiry\s*\?\s*<ProductConfigurator/);
  assert.match(productContent, /const isUnavailable\s*=\s*!product\.purchasable/);
  assert.match(productContent, /href=\{`\/contact\?part=/);
  assert.match(wiperPage, /wiperSet\.purchasable/);
  assert.match(wiperPage, /wiperSet\.purchasable \? \([\s\S]*?<WiperPurchase[\s\S]*?\) : \([\s\S]*?href=\{`\/contact\?part=/);
  assert.match(homePage, /purchasable: item\.purchasable/);
  const preview = { purchasable: false, outOfStock: false, price: 53.4, compareAtPrice: 89 };
  assert.equal(cataloguePriceLabel(preview), 'Preview');
  assert.equal(catalogueComparePriceLabel(preview), null);
  const soldOut = { ...preview, outOfStock: true };
  assert.equal(cataloguePriceLabel(soldOut), '$53.40');
  assert.equal(catalogueComparePriceLabel(soldOut), '$89.00');
});

test("wiper checkout requires approved active commerce state", () => {
  assert.match(wiperQuery, /\.eq\("content_status", "approved"\)/);
  assert.match(wiperQuery, /\.eq\("commerce_status", "active"\)/);
  assert.match(wiperQuery, /\.eq\("checkout_enabled", true\)/);
});

test("checkout accepts only canonical vehicle references", () => {
  assert.match(checkoutRepository, /Legacy vehicle fitment references are no longer accepted/);
  assert.doesNotMatch(checkoutRepository, /\.from\("vehicle_applications"\)/);
  assert.doesNotMatch(checkoutRepository, /\.from\("vehicle_fitment_applications"\)/);
  assert.match(checkoutRepository, /\.from\("vehicle_catalog_applications"\)/);
  assert.match(checkoutRepository, /\.eq\("vehicle_catalog_wiper_fitments.fitment_status", "published"\)/);
  assert.match(checkoutRepository, /\.eq\("vehicle_catalog_wiper_fitments.wiper_configurations.configuration_status", "published"\)/);
});

test("production checkout cannot use the database-bypassing test product", () => {
  assert.match(checkoutRepository, /Checkout test products are disabled/);
  assert.match(checkoutRepository, /!deps\.allowTestProduct/);
  const composition=readFileSync('src/infrastructure/di/checkout/index.ts','utf8');
  assert.match(composition, /process\.env\.NODE_ENV !== "production"/);
  assert.match(composition, /ENABLE_CHECKOUT_TEST_PRODUCT === "true"/);
});
