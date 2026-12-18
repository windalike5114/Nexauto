import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

const scope = JSON.parse(fs.readFileSync('scripts/catalog/large-vehicle-library-scope.json', 'utf8'));
test('approved whole-model scope includes Isuzu N and protects the four reviewed passenger/pickup names', () => {
  assert.equal(scope.models.length, 83);
  assert.equal(new Set(scope.models.map(row => row.modelId)).size, 83);
  const keys = new Set(scope.models.map(row => `${row.make}|${row.model}`));
  assert(keys.has('ISUZU|N'));
  for (const key of ['FIAT|600', 'FORD|F-SERIES', 'VOLVO|850', 'VOLVO|940',
    'TOYOTA|HIACE', 'NISSAN|CARAVAN', 'TOYOTA|HILUX', 'NISSAN|NAVARA']) assert(!keys.has(key), key);
  assert(keys.has('FIAT|Series 600'));
});

test('membership publication is a separate guarded transaction with an exact inverse', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'nexauto-library-plan-'));
  try {
    const result = spawnSync(process.execPath, ['scripts/catalog/prepare-large-vehicle-library.mjs', directory], {encoding: 'utf8', windowsHide: true});
    assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.parse(result.stdout).productionExecuted, false);
    const apply = fs.readFileSync(path.join(directory, 'apply-membership.sql'), 'utf8');
    const rollback = fs.readFileSync(path.join(directory, 'rollback-membership.sql'), 'utf8');
    for (const sql of [apply, rollback]) {
      assert.match(sql, /^begin;/);
      assert.match(sql, /matched <> 83/);
      assert.doesNotMatch(sql, /update public.vehicle_catalog_applications|delete from|truncate /i);
      for (const model of scope.models) assert(sql.includes(model.modelId));
    }
    assert.match(apply, /set library_id = 'large_vehicles'/);
    assert.match(rollback, /set library_id = 'standard'/);
  } finally {
    for (const name of ['apply-membership.sql', 'rollback-membership.sql', 'scope.json']) fs.unlinkSync(path.join(directory, name));
    fs.rmdirSync(directory);
  }
});
