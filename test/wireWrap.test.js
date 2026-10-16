import assert from 'node:assert/strict';
import test from 'node:test';
import { wrapLineForWire, wrapTextForWire } from '../src/text/wireWrap.js';

test('wraps wire lines at whitespace and removes the whitespace break', () => {
  assert.deepEqual(
    wrapLineForWire('Mostly sunny with a chance of showers and thunderstorms.', 24),
    ['Mostly sunny with a', 'chance of showers and', 'thunderstorms.']
  );
});

test('wraps wire lines after hyphens and preserves the hyphen', () => {
  assert.deepEqual(
    wrapLineForWire('Washington-Frederick-Carroll-Northern-Baltimore-Northwest-Montgomery-', 32),
    ['Washington-Frederick-Carroll-', 'Northern-Baltimore-Northwest-', 'Montgomery-']
  );
});

test('does not exceed width when a hyphen appears just beyond the limit', () => {
  const wrapped = wrapLineForWire('1234567890-abc', 10);

  assert.deepEqual(wrapped, ['1234567890', '-abc']);
  assert.ok(wrapped.every((line) => line.length <= 10));
});

test('wraps each input line independently', () => {
  assert.deepEqual(
    wrapTextForWire('Eastern Loudoun-Western Loudoun-\nMostly cloudy with isolated showers.', 20),
    ['Eastern Loudoun-', 'Western Loudoun-', 'Mostly cloudy with', 'isolated showers.']
  );
});
