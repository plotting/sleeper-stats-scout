import test from 'node:test';
import assert from 'node:assert/strict';
import { marginBuckets, MARGIN_BUCKETS } from '../src/utils/marginBuckets';

const g = (home: number | null, away: number | null, is_playoff = false, is_consolation = false) =>
  ({ home_score: home, away_score: away, is_playoff, is_consolation }) as any;

test('buckets by margin with boundaries [0,5) [5,10) [10,15) [15,25) 25+', () => {
  const rows = [g(100, 100), g(104.9, 100), g(105, 100), g(110, 100), g(115, 100), g(124.9, 100), g(125, 100), g(200, 100)];
  const r = marginBuckets(rows);
  assert.deepEqual(MARGIN_BUCKETS.map((b) => b.label), ['Under 5', '5 to 10', '10 to 15', '15 to 25', '25+']);
  assert.deepEqual(r.buckets.map((b) => b.regular), [2, 1, 1, 2, 2]);
  assert.equal(r.total.regular, 8);
});

test('splits regular from playoff/consolation, skips unplayed, reports shares', () => {
  const rows = [g(100, 98), g(120, 100, true), g(130, 100, false, true), g(null, 90), g(0, 0), g(101, 100)];
  const r = marginBuckets(rows);
  assert.equal(r.total.regular, 2);
  assert.equal(r.total.postseason, 2);
  assert.equal(r.total.all, 4);
  const under5 = r.buckets[0];
  assert.equal(under5.regular, 2);
  assert.equal(under5.regularPct, 100);
  assert.equal(r.buckets[3].postseason, 1);
  assert.equal(r.buckets[3].postseasonPct, 50);
  assert.equal(r.buckets[4].allPct, 25);
});
