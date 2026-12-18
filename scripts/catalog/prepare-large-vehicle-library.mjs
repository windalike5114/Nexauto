import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

// Generates reviewable SQL only. Production execution is a separate explicit step.
const scope = JSON.parse(fs.readFileSync(new URL('./large-vehicle-library-scope.json', import.meta.url), 'utf8'));
const directory = path.resolve(process.argv[2] ?? 'outputs/large-vehicle-library-20261030');
assert.equal(scope.libraryId, 'large_vehicles');
assert.equal(scope.models.length, 83);
assert.equal(new Set(scope.models.map(row => row.modelId)).size, 83);
const protectedModels = new Set(['FIAT|600', 'FORD|F-SERIES', 'VOLVO|850', 'VOLVO|940',
  'TOYOTA|HIACE', 'NISSAN|CARAVAN', 'TOYOTA|HILUX', 'NISSAN|NAVARA']);
const literal = value => "'" + value.replaceAll("'", "''") + "'";
for (const row of scope.models) {
  assert.match(row.modelId, /^md_[0-9a-f]{20}$/);
  assert(!protectedModels.has(`${row.make}|${row.model}`));
}
assert(scope.models.some(row => row.make === 'ISUZU' && row.model === 'N'));
const values = scope.models.map(row => `(${literal(row.modelId)}, ${literal(row.make)}, ${literal(row.model)})`).join(',\n');
function operation(from, to) {
  return `begin;
set local lock_timeout = '3s';
create temporary table library_scope(model_id text primary key, make_name text, model_name text) on commit drop;
insert into library_scope values ${values};
do $$
declare matched integer;
begin
  select count(*) into matched from library_scope s
  join public.vehicle_catalog_models m on m.model_id = s.model_id and m.name = s.model_name
  join public.vehicle_catalog_makes k on k.make_id = m.make_id and k.name = s.make_name
  where m.library_id in (${literal(from)}, ${literal(to)});
  if matched <> 83 then raise exception 'Vehicle scope changed; expected exactly 83 models'; end if;
end $$;
update public.vehicle_catalog_models m set library_id = ${literal(to)}
from library_scope s where m.model_id = s.model_id and m.library_id = ${literal(from)};
select count(*) as scoped_models from public.vehicle_catalog_models m
join library_scope s using(model_id) where m.library_id = ${literal(to)};
commit;
`;
}
fs.mkdirSync(directory, {recursive: true});
fs.writeFileSync(path.join(directory, 'apply-membership.sql'), operation('standard', 'large_vehicles'));
fs.writeFileSync(path.join(directory, 'rollback-membership.sql'), operation('large_vehicles', 'standard'));
fs.writeFileSync(path.join(directory, 'scope.json'), JSON.stringify(scope, null, 2) + '\n');
console.log(JSON.stringify({models: 83, directory, productionExecuted: false}));
