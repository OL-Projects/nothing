import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ordinal, realFromRaw, badgeFor } from '../src/logic.js';

test('ordinal: basic', () => {
  assert.equal(ordinal(1), '1st');
  assert.equal(ordinal(2), '2nd');
  assert.equal(ordinal(3), '3rd');
  assert.equal(ordinal(4), '4th');
});
test('ordinal: teens are all th', () => {
  assert.equal(ordinal(11), '11th');
  assert.equal(ordinal(12), '12th');
  assert.equal(ordinal(13), '13th');
});
test('ordinal: 21/22/23 and 111/112/113', () => {
  assert.equal(ordinal(21), '21st');
  assert.equal(ordinal(22), '22nd');
  assert.equal(ordinal(23), '23rd');
  assert.equal(ordinal(111), '111th');
  assert.equal(ordinal(112), '112th');
});
test('ordinal: thousands separator', () => {
  assert.equal(ordinal(1532), '1,532nd');
  assert.equal(ordinal(1000000), '1,000,000th');
});
test('realFromRaw subtracts baseline, never negative', () => {
  assert.equal(realFromRaw(1, 1), 0);
  assert.equal(realFromRaw(5, 1), 4);
  assert.equal(realFromRaw(0, 1), 0);   // clamps
  assert.equal(realFromRaw('7', 1), 6); // string-safe
});
test('badgeFor tiers', () => {
  assert.equal(badgeFor(1), 'Initiate');
  assert.equal(badgeFor(3), 'Repeat Offender');
  assert.equal(badgeFor(10), 'Curious++');
  assert.equal(badgeFor(25), 'Committed');
  assert.equal(badgeFor(50), 'Devout');
  assert.equal(badgeFor(100), 'Centurion of Nothing');
});
