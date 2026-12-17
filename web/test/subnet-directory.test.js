import assert from 'node:assert/strict';
import test from 'node:test';
import { filterSubnets } from '../src/subnet-directory.js';

const ids = Object.freeze([
  'zxyab-abcde-aaaaa-cai',
  'abcde-fghij-bbbbb-cai',
  'klmno-abcde-ccccc-cai',
]);

test('blank filters restore the complete directory', () => {
  assert.deepEqual(filterSubnets(ids, ''), ids);
  assert.deepEqual(filterSubnets(ids, '  \t '), ids);
});

test('mixed-case prefixes match principal text', () => {
  assert.deepEqual(filterSubnets(ids, 'AbCdE-Fg'), [ids[1]]);
});

test('fragments match within a principal and across separators', () => {
  assert.deepEqual(filterSubnets(ids, '  Hij-Bb  '), [ids[1]]);
});

test('unmatched fragments return no options and clearing restores them', () => {
  assert.deepEqual(filterSubnets(ids, 'zzzzz'), []);
  assert.deepEqual(filterSubnets(ids, ''), ids);
});

test('matching options retain the supplied directory order', () => {
  assert.deepEqual(filterSubnets(ids, '-AbCdE-'), [ids[0], ids[2]]);
  assert.deepEqual(filterSubnets(ids, 'cai'), ids);
});
