import test from 'node:test';
import assert from 'node:assert/strict';
import { manifest } from '../src/pwa/manifest';

test('manifest has what the home screen needs', () => {
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.theme_color, '#020617');
  assert.equal(manifest.background_color, '#020617');
  const icons = manifest.icons ?? [];
  assert.ok(icons.some((i) => i.sizes === '192x192' && i.type === 'image/png'));
  assert.ok(icons.some((i) => i.sizes === '512x512' && i.type === 'image/png'));
  assert.ok(icons.some((i) => (i.purpose ?? '').includes('maskable')));
});
