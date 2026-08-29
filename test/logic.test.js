import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ordinal, realFromRaw, titleFor,
  bucketKey, dayKey, addClicks, totalClicks, clicksOnDay, clicksInHour,
  byHourOfDay, byDay, peakHour,
} from '../src/logic.js';

test('ordinal basics + teens + separators', () => {
  assert.equal(ordinal(1), '1st');
  assert.equal(ordinal(11), '11th');
  assert.equal(ordinal(22), '22nd');
  assert.equal(ordinal(1532), '1,532nd');
});
test('realFromRaw clamps + string-safe', () => {
  assert.equal(realFromRaw(3,5), 0);
  assert.equal(realFromRaw('7',0), 7);
});
test('titleFor boundaries', () => {
  assert.equal(titleFor(0), '');
  assert.equal(titleFor(1), 'Initiate');
  assert.equal(titleFor(50), 'Repeat Offender');
  assert.equal(titleFor(5000), 'Legend of the Void');
});

// ---- stats ----
const D = (y,mo,day,h) => new Date(y,mo-1,day,h,0,0); // local-time date

test('bucketKey / dayKey format with padding', () => {
  assert.equal(bucketKey(D(2026,8,29,9)), '2026-08-29|09');
  assert.equal(bucketKey(D(2026,12,5,23)), '2026-12-05|23');
  assert.equal(dayKey(D(2026,1,3,0)), '2026-01-03');
});

test('addClicks + totalClicks accumulate', () => {
  let b={};
  addClicks(b, 5, D(2026,8,29,9));
  addClicks(b, 3, D(2026,8,29,9));   // same hour bucket
  addClicks(b, 2, D(2026,8,29,10));  // next hour
  assert.equal(b['2026-08-29|09'], 8);
  assert.equal(b['2026-08-29|10'], 2);
  assert.equal(totalClicks(b), 10);
});

test('clicksOnDay sums across hours of that day only', () => {
  let b={};
  addClicks(b, 4, D(2026,8,29,8));
  addClicks(b, 6, D(2026,8,29,20));
  addClicks(b, 99, D(2026,8,30,8)); // different day
  assert.equal(clicksOnDay(b, D(2026,8,29,0)), 10);
  assert.equal(clicksOnDay(b, D(2026,8,30,0)), 99);
});

test('clicksInHour returns that hour bucket', () => {
  let b={};
  addClicks(b, 7, D(2026,8,29,14));
  assert.equal(clicksInHour(b, D(2026,8,29,14)), 7);
  assert.equal(clicksInHour(b, D(2026,8,29,15)), 0);
});

test('byHourOfDay sums across days into 24 slots', () => {
  let b={};
  addClicks(b, 3, D(2026,8,29,9));
  addClicks(b, 5, D(2026,8,30,9));  // same hour-of-day, different day
  addClicks(b, 2, D(2026,8,29,22));
  const arr = byHourOfDay(b);
  assert.equal(arr.length, 24);
  assert.equal(arr[9], 8);   // 3+5
  assert.equal(arr[22], 2);
  assert.equal(arr[0], 0);
});

test('byDay returns contiguous ascending window with zeros for empty days', () => {
  let b={};
  addClicks(b, 4, D(2026,8,27,10));
  addClicks(b, 9, D(2026,8,29,10));
  const series = byDay(b, D(2026,8,29,12), 3); // 27,28,29
  assert.deepEqual(series.map(x=>x.day), ['2026-08-27','2026-08-28','2026-08-29']);
  assert.deepEqual(series.map(x=>x.count), [4,0,9]);
});

test('peakHour finds busiest hour-of-day, earliest on tie', () => {
  let b={};
  addClicks(b, 5, D(2026,8,29,8));
  addClicks(b, 5, D(2026,8,29,20)); // tie with hour 8
  addClicks(b, 10, D(2026,8,29,14));
  assert.deepEqual(peakHour(b), { hour: 14, count: 10 });
  // tie case
  let b2={};
  addClicks(b2, 3, D(2026,8,29,6));
  addClicks(b2, 3, D(2026,8,29,18));
  assert.equal(peakHour(b2).hour, 6); // earliest
});
