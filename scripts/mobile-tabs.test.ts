import test from 'node:test';
import assert from 'node:assert/strict';
import { activeTab, MOBILE_TABS } from '../src/components/mobile/mobileTabs';

test('activeTab maps routes to bottom tabs', () => {
  assert.equal(activeTab('/'), 'home');
  assert.equal(activeTab('/team/4'), 'home');
  assert.equal(activeTab('/records'), 'records');
  assert.equal(activeTab('/trade-calculator'), 'trade');
  assert.equal(activeTab('/trades'), 'trade');
  assert.equal(activeTab('/analytics'), 'analytics');
  assert.equal(activeTab('/draft'), 'more');
  assert.equal(activeTab('/admin'), 'more');
});

test('tabs are home, records, trade, analytics, more', () => {
  assert.deepEqual(MOBILE_TABS.map((t) => t.key), ['home', 'records', 'trade', 'analytics', 'more']);
});
