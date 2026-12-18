import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkArchitecture, productionFiles } from '../scripts/check-architecture.mjs';

function inspect(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nexauto-architecture-'));
  try {
    fs.writeFileSync(path.join(root, 'tsconfig.json'), JSON.stringify({ compilerOptions: { moduleResolution: 'bundler', module: 'esnext', paths: { '@/*': ['./*'] } } }));
    for (const [file, code] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      fs.writeFileSync(path.join(root, file), code);
    }
    return checkArchitecture(root, Object.keys(files));
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
}

test('architecture rejects alias and dynamic cross-layer imports and unresolved paths', () => {
  const errors = inspect({
    'src/application/vehicle/index.ts': "export const read = () => import('@/src/infrastructure/db'); import './missing';",
    'src/infrastructure/db/index.ts': 'export const db = 1;',
  });
  assert.ok(errors.some(error => error.includes('application dependency')));
  assert.ok(errors.some(error => error.includes('unresolved import')));
  assert.ok(inspect({ 'src/domain/vehicle/index.ts': "import x from 'react'; export {x};" }).some(error => error.includes('domain dependency')));
  assert.ok(inspect({ 'src/application/vehicle/index.ts': 'export const load = (name: string) => import(name);' }).some(error => error.includes('nonliteral')));
});

test('architecture rejects private module imports, cycles and client transitive server access', () => {
  const errors = inspect({
    'components/widget.tsx': "'use client'; import '../src/interface/vehicle';",
    'src/interface/vehicle/index.ts': "import '../../infrastructure/db/internal'; export * from './cycle';",
    'src/interface/vehicle/cycle.ts': "import './index';",
    'src/infrastructure/db/internal.ts': 'export const secret = 1;',
  });
  for (const reason of ['concrete dependency outside DI', 'cross-module internal', 'dependency cycle', 'server dependency reachable from client']) assert.ok(errors.some(error => error.includes(reason)), reason);
  assert.ok(inspect({ 'components/server.tsx': "import '../src/infrastructure/db';", 'src/infrastructure/db/index.ts': 'export const db = 1;' }).some(error => error.includes('component imports database infrastructure')));
});

test('architecture rejects runtime globals, unsafe typing and oversized functions', () => {
  const errors = inspect({ 'src/domain/vehicle/index.ts': `export function rule() {\n${'\n'.repeat(51)}return (process.env.VALUE as any)!; }` });
  for (const reason of ['unsafe assertion/any', 'framework/runtime global', 'exceeds 50 lines']) assert.ok(errors.some(error => error.includes(reason)), reason);
  assert.ok(inspect({ 'src/infrastructure/db/index.ts': 'class DbRepository {} export const db = new DbRepository();' }).some(error => error.includes('constructed outside DI')));
});

test('architecture accepts domain ports, application factories and explicit DI', () => {
  assert.deepEqual(inspect({
    'src/domain/vehicle/index.ts': 'export interface Port { read(): string }',
    'src/application/vehicle/index.ts': "import type {Port} from '../../domain/vehicle'; export const lookup = (port:Port):{ok:true;value:string} => ({ok:true,value:port.read()});",
    'src/infrastructure/db/index.ts': "import type {Port} from '../../domain/vehicle'; export const port:Port = {read:()=> 'ok'};",
    'src/infrastructure/di/vehicle.ts': "import {port} from '../db'; import {lookup} from '../../application/vehicle'; export const read = () => lookup(port);",
  }), []);
});

test('architecture applies type and function limits to old app, lib and components without exclusions',()=>{
  for(const prefix of ['app/example','lib/queries/example','components/example']){
    const errors=inspect({[prefix+'.ts']:`export function oldPath() {\n${'\n'.repeat(51)}return (1 as any)!;}`});
    assert.ok(errors.some(error=>error.includes('unsafe assertion/any')));
    assert.ok(errors.some(error=>error.includes('exceeds 50 lines')));
  }
});

test('architecture rejects leaking transport contracts and application exception/plain-value flow',()=>{
  assert.ok(inspect({'src/domain/catalogue/index.ts':'export type PublicProductDto={sku:string};'}).some(error=>error.includes('transport DTO')));
  const errors=inspect({'src/application/checkout/index.ts':"export const makeCheckout=()=>async()=>{throw Error('conflict');}; export const run=async()=>({orderId:'private'});"});
  assert.ok(errors.some(error=>error.includes('instead of throwing')));
  assert.ok(errors.some(error=>error.includes('contract must return Result')));
});

test('architecture rejects components reading old database wrappers',()=>{
  const errors=inspect({'components/product.tsx':"import {read} from '@/lib/queries/product';export const Product=read;",'lib/queries/product.ts':'export const read=()=>1;'});
  assert.ok(errors.some(error=>error.includes('component imports database infrastructure')));
});

test('architecture rejects SDK constructors and factories including aliased imports outside DI', () => {
  const errors = inspect({
    'lib/adapters.ts': "import StripeSdk from 'stripe'; import {createClient as database} from '@supabase/supabase-js'; import {createSupabaseAdminClient as storage} from '@/src/infrastructure/di/database';\nnew StripeSdk('key');\ndatabase('url','key');\nstorage();",
    'src/infrastructure/di/client.ts': "import Stripe from 'stripe'; export const client=new Stripe('key');",
  });
  assert.equal(errors.filter(error => error.includes('constructed outside DI')).length, 3);
  assert.ok(errors.every(error => !error.startsWith('src/infrastructure/di/')));
});

test('architecture production inventory includes auth utilities and middleware', () => {
  assert.ok(productionFiles(process.cwd()).includes('middleware.ts'));
  assert.ok(productionFiles(process.cwd()).includes('src/infrastructure/di/session-middleware/index.ts'));
  assert.ok(productionFiles(process.cwd()).includes('src/infrastructure/di/session-server/index.ts'));
});

test('architecture cannot be bypassed by compressing an oversized function onto one line', () => {
  const statements = Array.from({length:51}, (_,index) => `const value${index}=${index};`).join('');
  const errors = inspect({'components/compressed.ts':`export function compressed(){${statements}return value0;}`});
  assert.ok(errors.some(error => error.includes('function exceeds 50 lines')));
});
