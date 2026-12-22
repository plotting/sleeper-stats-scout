import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldShowInstallHint } from '../src/components/mobile/installHint';

test('install hint shows only on a phone, not installed, not dismissed', () => {
  assert.equal(shouldShowInstallHint({ standalone: false, dismissed: false, isMobile: true }), true);
  assert.equal(shouldShowInstallHint({ standalone: true, dismissed: false, isMobile: true }), false);
  assert.equal(shouldShowInstallHint({ standalone: false, dismissed: true, isMobile: true }), false);
  assert.equal(shouldShowInstallHint({ standalone: false, dismissed: false, isMobile: false }), false);
});
