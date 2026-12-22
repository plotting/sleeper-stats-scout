import test from 'node:test';
import assert from 'node:assert/strict';
import { canHover } from '../src/lib/touch';

test('canHover is true only when the primary pointer can hover', () => {
  const yes = (q: string) => ({ matches: q === '(hover: hover) and (pointer: fine)' });
  const no = () => ({ matches: false });
  assert.equal(canHover(yes), true);
  assert.equal(canHover(no), false);
});
