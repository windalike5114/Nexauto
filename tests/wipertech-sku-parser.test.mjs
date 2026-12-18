import assert from 'node:assert/strict';
import test from 'node:test';
import { parseWiperTechBladeSku, parseWiperTechKitSku } from '../scripts/catalog/wipertech-sku-parser.mjs';

test('supplier L suffix preserves passenger position and numeric length', () => {
  assert.deepEqual(parseWiperTechBladeSku('WTAWPB-28L_P'), {
    ok: true,
    value: { rawSku: 'WTAWPB-28L_P', adapter: 'WTAWPB', lengthIn: 28, suffix: 'L', position: 'passenger' },
  });
  assert.equal(parseWiperTechBladeSku('WTACFD-22L_P').value?.lengthIn, 22);
});

test('two equal lengths remain two front blades rather than a single blade', () => {
  const result = parseWiperTechKitSku('WTAWPB-28_D__WTAWPB-28L_P');
  assert.equal(result.ok, true);
  assert.deepEqual(result.value?.blades.map((blade) => [blade.position, blade.lengthIn]), [['driver', 28], ['passenger', 28]]);
});

test('single front center remains distinct from a missing passenger', () => {
  assert.equal(parseWiperTechBladeSku('WUA-21_C').value?.position, 'center');
  assert.equal(parseWiperTechBladeSku('WUA-21_D').value?.position, 'driver');
});

test('Transit Custom keeps both rear positions and the passenger blade', () => {
  const result = parseWiperTechKitSku('WTAWPB-30_D__WTAWPB-28L_P__WUM-14_R1__WUM-14_R2');
  assert.deepEqual(result.value?.blades.map((blade) => blade.position), ['driver', 'passenger', 'rear', 'rear2']);
});

test('source lengths are independent of the current sellable length list', () => {
  assert.equal(parseWiperTechBladeSku('WTAPT-32_D').value?.lengthIn, 32);
  assert.equal(parseWiperTechBladeSku('WTRC43D-7_R1').value?.lengthIn, 7);
});

test('invalid or ambiguous input fails instead of creating a partial kit', () => {
  for (const sku of [null, '', 'WUA-0_D', 'WUA-41_D', 'WUA-28L', 'WUA-28X_P', 'WUA-28_P_2', 'WUA-18_D__']) {
    assert.equal(parseWiperTechKitSku(sku).ok, false);
  }
  assert.equal(parseWiperTechKitSku('WUA-21_D__WUA-22_D').reason, 'duplicate_blade_position');
  assert.equal(parseWiperTechKitSku('WUA-21_C__WUA-22_P').reason, 'conflicting_front_structure');
});
