import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ordinal, realFromRaw, titleFor } from '../src/logic.js';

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
test('ordinal: 21/22/23 and 111/112', () => {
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
test('realFromRaw subtracts baseline, never negative, string-safe', () => {
  assert.equal(realFromRaw(0, 0), 0);
  assert.equal(realFromRaw(5, 0), 5);
  assert.equal(realFromRaw(3, 5), 0);   // clamps
  assert.equal(realFromRaw('7', 0), 7);
});
test('titleFor tiers at boundaries', () => {
  assert.equal(titleFor(0), '');
  assert.equal(titleFor(1), 'Initiate');
  assert.equal(titleFor(10), 'Curious');
  assert.equal(titleFor(50), 'Repeat Offender');
  assert.equal(titleFor(200), 'Committed');
  assert.equal(titleFor(500), 'Devout Clicker');
  assert.equal(titleFor(1000), 'Nothing Incarnate');
  assert.equal(titleFor(5000), 'Legend of the Void');
});
test('titleFor just-below boundaries', () => {
  assert.equal(titleFor(9), 'Initiate');
  assert.equal(titleFor(49), 'Curious');
  assert.equal(titleFor(4999), 'Nothing Incarnate');
});
