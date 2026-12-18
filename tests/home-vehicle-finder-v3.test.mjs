import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = (path) => readFileSync(path, "utf8");
const vehicleCatalog = source("src/infrastructure/vehicle/applications.ts");
const publicCatalog = source("src/infrastructure/vehicle/public-catalog.ts");
const composition = source("src/infrastructure/di/vehicle/index.ts");
const storefrontQuery = source("src/interface/catalogue-match/index.ts");
const catalogueComposition = source("src/infrastructure/di/catalogue/index.ts");
const storefrontPage = source("app/shop/catalogue-page.tsx");
const applicationRoute = source("app/api/vehicles/applications/route.ts");
const catalogRoute = source("app/api/vehicles/catalog/route.ts");

// Wiring checks complement the behavioural suites in vehicle-application-data,
// vehicle-catalog-security, global-vehicle-context and storefront-page. They do
// not substitute for the browser acceptance of the vehicle selection flow.
test("vehicle finder routes use the V5 scoped catalogue providers", () => {
  assert.match(catalogRoute, /vehicleCatalogGET as GET/);
  assert.match(composition, /createCatalogHandler\(lookup, vehicleCatalogGuard\)/);
  for (const provider of ["listPublicVehicleMakes", "listPublicVehicleModels", "listPublicVehicleYears"]) {
    assert.ok(publicCatalog.includes(provider));
  }
  assert.match(applicationRoute, /vehicleApplicationsGET as GET/);
  assert.match(composition, /createApplicationsHandler\(lookup, vehicleEndpointGuard\('applications'\)\)/);
  assert.match(composition, /makeVehicleLookup\(vehicleRepository\)/);
  assert.match(source('src/infrastructure/vehicle/repository.ts'), /makeApplicationQuery\(database, navigation.models\)/);
  for (const query of [vehicleCatalog, publicCatalog]) {
    assert.doesNotMatch(query, /NEXAUTO_V4|vehicle_fitment_applications|vehicle_generations/);
  }
});

test("storefront matching delegates published V5 evidence to the shared layered rules", () => {
  const repository=source('src/infrastructure/fitment/repository.ts');
  assert.match(repository, /\.from\('vehicle_catalog_product_fitments'\)/);
  assert.match(repository, /\.in\('application_id',selected\)/);
  assert.match(repository, /\.eq\('fitment_status','published'\)/);
  assert.match(storefrontQuery, /fitmentAccess\(ids, entries.map\(catalogueFitmentProduct\)\)/);
  assert.match(catalogueComposition, /resolveVehicleSelection\(vehicle\)/);
  assert.match(catalogueComposition, /matchStorefrontCatalogue\(entries,resolved.vehicle,resolved.applications\)/);
  assert.doesNotMatch(storefrontQuery, /\.from\('vehicle_product_fitments'\)/);
});

test("application lookup scopes exact year and active make/model membership before mapping", () => {
  assert.match(vehicleCatalog, /\.from\('vehicle_catalog_applications'\)\.select\(vehicleApplicationProjection\)/);
  assert.match(vehicleCatalog, /\.in\('model_id', model.modelIds\)\.eq\('years.model_year', year\)/);
  assert.match(vehicleCatalog, /\.eq\('model.make_id', makeId\)/);
  assert.match(vehicleCatalog, /\.eq\('status', 'active'\)\.eq\('model.status', 'active'\)/);
  assert.match(vehicleCatalog, /\.eq\('model.make.status', 'active'\)/);
  assert.match(vehicleCatalog, /mapVehicleApplications/);
  assert.match(vehicleCatalog, /\.limit\(501\)/);
});

test("catalogue pages use the server-validated shared vehicle rather than old URL selections", () => {
  const serverContext = source("lib/server/vehicle-context.ts");
  const composition=source('src/infrastructure/di/vehicle-selection/index.ts');
  assert.match(serverContext, /readStoredVehicleContext,readVehicleContextState/);
  assert.match(composition, /await cookies\(\)/);
  assert.match(composition, /parse:parseEncodedVehicleContext,resolve:resolveVehicleSelection/);
  assert.match(storefrontPage, /const vehicle=await readStoredVehicleContext\(\)/);
  assert.match(source('app/parts/page.tsx'), /permanentRedirect\(appRoute\(legacyCatalogueLocation\(await searchParams\)\)\)/);
  assert.match(source('app/shop/page.tsx'), /StorefrontCatalogPage params=\{params\}/);
  assert.doesNotMatch(storefrontPage, /parseVehicleSelection|queryVehicle/);
});

test("shared layout owns the vehicle context and selection editor", () => {
  const layout = source("app/layout.tsx");
  const bar = source("components/vehicle-selection-bar.tsx");
  assert.match(layout, /VehicleContextProvider bootstrap=\{bootstrap\}/);
  assert.match(layout, /<VehicleSelectionBar \/>/);
  assert.match(bar, /vehicleContextDetails\(vehicle\)/);
  assert.match(bar, /VehicleFinder/);
  assert.match(bar, /onSelect=\{selection=>selectVehicle\(selection,vehicleSelectionDestination\(pathname\)\)\}/);
});

test("catalogue providers cache bounded reads and filter model/year scope in the database", () => {
  assert.match(publicCatalog, /unstable_cache/);
  assert.match(publicCatalog, /\.eq\('make_id',makeId\)/);
  assert.match(publicCatalog, /\.eq\('library_id','standard'\)\.eq\('status','active'\)/);
  assert.match(publicCatalog, /\.from\('vehicle_catalog_model_years'\)/);
  assert.match(publicCatalog, /\.eq\('make_id',makeId\)\.in\('model_id',model.modelIds\)/);
  assert.match(publicCatalog, /\.limit\(1,\{referencedTable:'applications'\}\)/);
  assert.match(publicCatalog, /\.limit\(1,\{referencedTable:'applications.years'\}\)/);
  assert.match(publicCatalog, /data.length > 500/);
});

test("high-confidence wiper evidence stays in the review dataset", () => {
  const demoRows = JSON.parse(readFileSync("data/wiper-high-confidence-demo.json", "utf8"));
  const zwe = demoRows.find((row) => row.chassisCodes.includes("ZWE211") && row.chassisCodes.includes("ZWE219"));
  assert.equal(demoRows.length, 80);
  assert.equal(zwe.confidence, 0.8);
  assert.deepEqual(zwe.suggestedConfiguration, { driverLengthIn: 28, passengerLengthIn: 14, rearLengthIn: null });
});
