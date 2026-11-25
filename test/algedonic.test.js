// Unit tests for the algedonic signal core (run: npm test).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSignal, escalate, escalatesAt, acknowledge, resolve, meter } from '../src/core/algedonic.js';

const T0 = Date.parse('2026-11-16T09:00:00Z');
const HOUR = 60 * 60 * 1000;

function pain(intensity = 3, overrides = {}) {
  return createSignal({ id: 's1', kind: 'pain', intensity, note: 'Build is red', issueKey: 'PAY-1', projectKey: 'PAY', raisedBy: 'u1', now: T0, ...overrides });
}

test('rejects invalid kind and intensity', () => {
  assert.throws(() => pain(0));
  assert.throws(() => pain(6));
  assert.throws(() => createSignal({ id: 'x', kind: 'meh', intensity: 3, now: T0 }));
});

test('a pain signal stays at its level until the window runs out', () => {
  const { signal, escalations } = escalate(pain(3), T0 + 23 * HOUR);
  assert.equal(signal.levelIndex, 0);
  assert.equal(escalations.length, 0);
});

test('it jumps one level up when the window runs out, and the new clock starts at the deadline', () => {
  const { signal, escalations } = escalate(pain(3), T0 + 25 * HOUR);
  assert.equal(signal.levelIndex, 1);
  assert.deepEqual(escalations.map((e) => e.levelName), ['Program']);
  assert.equal(signal.levelEnteredAt, new Date(T0 + 24 * HOUR).toISOString());
});

test('a long-ignored signal climbs several levels at once and stops at the top', () => {
  const { signal, escalations } = escalate(pain(3), T0 + 500 * HOUR);
  assert.equal(signal.levelIndex, 2);
  assert.equal(escalations.length, 2);
  assert.equal(escalatesAt(signal), null);
});

test('stronger pain escalates faster (intensity 5 = quarter of the window)', () => {
  assert.equal(escalatesAt(pain(5)), new Date(T0 + 6 * HOUR).toISOString());
  assert.equal(escalatesAt(pain(1)), new Date(T0 + 48 * HOUR).toISOString());
});

test('acknowledging does not stop the clock, resolving does', () => {
  const acknowledged = acknowledge(pain(3), 'lead', T0 + HOUR);
  assert.equal(escalate(acknowledged, T0 + 30 * HOUR).signal.levelIndex, 1);
  const resolved = resolve(pain(3), 'lead', T0 + HOUR, 'fixed the pipeline');
  assert.equal(escalate(resolved, T0 + 300 * HOUR).signal.levelIndex, 0);
  assert.equal(resolved.history.at(-1).note, 'fixed the pipeline');
});

test('pleasure signals never escalate', () => {
  const praise = pain(4, { kind: 'pleasure' });
  assert.equal(escalatesAt(praise), null);
  assert.equal(escalate(praise, T0 + 1000 * HOUR).signal.levelIndex, 0);
});

test('escalate does not modify its input', () => {
  const original = pain(3);
  const copy = structuredClone(original);
  escalate(original, T0 + 100 * HOUR);
  assert.deepEqual(original, copy);
});

test('meter: null with no signals, -100 all pain, pain that climbed weighs more, recent pleasure balances', () => {
  assert.equal(meter([], T0), null);
  assert.equal(meter([pain(3)], T0), -100);
  const climbed = { ...pain(3), levelIndex: 2 };
  const praise = pain(3, { kind: 'pleasure' });
  assert.equal(meter([pain(3), praise], T0), 0);
  assert.ok(meter([climbed, praise], T0) < 0);
  assert.equal(meter([praise], T0 + 30 * 24 * HOUR), 0); // old pleasure no longer counts
});
