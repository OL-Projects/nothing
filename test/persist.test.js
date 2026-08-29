import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeBuckets, sumBuckets, reconcile } from '../src/persist.js';

test('mergeBuckets: union of keys', () => {
  const a={'2026-08-29|09':5};
  const b={'2026-08-29|10':3};
  assert.deepEqual(mergeBuckets(a,b), {'2026-08-29|09':5,'2026-08-29|10':3});
});

test('mergeBuckets: per-key MAX heals a lagging store', () => {
  const idb={'2026-08-29|09':10}; // idb is ahead
  const ls ={'2026-08-29|09':7};  // ls lagged behind
  assert.deepEqual(mergeBuckets(idb,ls), {'2026-08-29|09':10});
});

test('mergeBuckets: handles null/undefined inputs', () => {
  assert.deepEqual(mergeBuckets(null, {'k':2}), {'k':2});
  assert.deepEqual(mergeBuckets({'k':4}, undefined), {'k':4});
  assert.deepEqual(mergeBuckets(null, null), {});
});

test('sumBuckets totals correctly', () => {
  assert.equal(sumBuckets({'a':3,'b':7,'c':0}), 10);
  assert.equal(sumBuckets({}), 0);
});

test('reconcile: merged buckets when consistent', () => {
  const r=reconcile({'h1':5},{'h1':5,'h2':2}, 7, 'REC');
  assert.equal(r.total, 7);
  assert.deepEqual(r.buckets, {'h1':5,'h2':2});
});

test('reconcile: heals a store that lost buckets, preserving lifetime total via scalar', () => {
  // buckets got wiped to almost nothing, but the redundant scalar total survived
  const r=reconcile({}, {}, 5000, 'RECOVERED');
  assert.equal(r.total, 5000);
  assert.equal(r.buckets['RECOVERED'], 5000);
});

test('reconcile: scalar lower than buckets does NOT reduce total (never shrink)', () => {
  const r=reconcile({'h1':100},{'h1':100}, 40, 'REC');
  assert.equal(r.total, 100);           // buckets win, no shrink
  assert.equal(r.buckets['REC'], undefined);
});

test('reconcile: idb ahead of ls, both partial — union recovers everything', () => {
  const idb={'h1':10,'h2':4};   // idb has h1,h2
  const ls ={'h2':4,'h3':6};    // ls has h2,h3
  const r=reconcile(idb, ls, 0, 'REC');
  assert.equal(r.total, 10+4+6); // 20 — nothing lost
  assert.deepEqual(r.buckets, {'h1':10,'h2':4,'h3':6});
});
