import { expect, it } from 'vitest';
import { splitTokenPath, formatTokenPath, tokenAccess, tokenIdentity } from '../src';

it('projects declared token paths without parsing the surrounding expression', () => {
  expect(splitTokenPath('control.sm.height')).toEqual(splitTokenPath('control / sm / height'));
  expect(tokenAccess('tokens', 'spacing.6')).toBe('tokens.spacing["6"]');
  expect(tokenAccess('tokens', ['a.b','x-y'])).toBe('tokens["a.b"]["x-y"]');
  expect([formatTokenPath('sizing/4'),formatTokenPath('spacing/2')].join(' / ')).toBe('sizing.4 / spacing.2');
  const index = new Set(['spacing/6','opaque.key','a.b/c']);
  expect(tokenIdentity(index, 'spacing.6')).toBe('spacing/6');
  expect(tokenIdentity(index, 'opaque/key')).toBe('opaque.key');
  expect(tokenIdentity(index, 'a.b/c')).toBe('a.b/c');
});
