import assert from 'node:assert/strict';
import type {Result} from '../../src/domain/result';
export function success<T,E>(result:Result<T,E>):T {
  assert.equal(result.ok,true,'Expected a successful use case result.');
  if(!result.ok)throw Error('Unexpected failed test result');
  return result.value;
}
export function failure<T,E>(result:Result<T,E>):E {
  assert.equal(result.ok,false,'Expected a failed use case result.');
  if(result.ok)throw Error('Unexpected successful test result');
  return result.error;
}
