import assert from 'node:assert/strict';
import test from 'node:test';
import { catalogueDisplayTitle } from '../src/interface/catalogue';

test('filter cards show interchange references before the fitment subtitle', () => {
  assert.deepEqual(catalogueDisplayTitle('NOF1803 Oil Filter Spin-On Fits Toyota / Lexus (Interchangeable with Z1096)', 'filters'), {
    title: 'NOF1803 Oil Filter Spin-On (Interchangeable with Z1096)',
    subtitle: 'Fits Toyota / Lexus',
  });
});

test('brake cards show interchange references above dimensions and fitment', () => {
  assert.deepEqual(catalogueDisplayTitle('NBP1295 Front Brake Pad Set · 139.5 × 54.4 × 16.6 mm · Fits Toyota Corolla Yaris Prius & Lexus LBX (Interchangeable with DB2544)', 'brakes'), {
    title: 'NBP1295 Front Brake Pad Set (Interchangeable with DB2544)',
    subtitle: '139.5 × 54.4 × 16.6 mm · Fits Toyota Corolla Yaris Prius & Lexus LBX',
  });
});

test('display titles preserve multiple references, legacy descriptions and other categories', () => {
  assert.deepEqual(catalogueDisplayTitle('NOF1 Oil Filter Fits Toyota (Interchangeable with A / B)', 'filters'), {
    title: 'NOF1 Oil Filter (Interchangeable with A / B)', subtitle: 'Fits Toyota',
  });
  assert.deepEqual(catalogueDisplayTitle('DB1149 Front Brake Pad Set · 119.2 × 74 × 15 mm · Fits Toyota Hilux', 'brakes'), {
    title: 'DB1149 Front Brake Pad Set', subtitle: '119.2 × 74 × 15 mm · Fits Toyota Hilux',
  });
  assert.deepEqual(catalogueDisplayTitle('Front Brake Pad Set', 'brakes'), { title: 'Front Brake Pad Set', subtitle: '' });
  assert.deepEqual(catalogueDisplayTitle('NOF1 Oil Filter (Interchangeable with A)', 'filters'), {
    title: 'NOF1 Oil Filter (Interchangeable with A)', subtitle: '',
  });
  assert.deepEqual(catalogueDisplayTitle('NBL1 Bulb Fits Toyota', 'bulbs'), { title: 'NBL1 Bulb Fits Toyota', subtitle: '' });
});
