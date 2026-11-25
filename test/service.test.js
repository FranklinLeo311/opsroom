// Integration tests for the Opsroom service with in-memory storage and a fake Jira (run: npm test).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createService, validateLadder, DEFAULT_LADDER } from '../src/backend/service.js';

const HOUR = 3600000;

/** A service with fakes; `state.now` can be moved forward and `comments` collects Jira comments. */
function setup({ commentOk = true } = {}) {
  const map = new Map();
  const state = { now: Date.parse('2026-11-16T09:00:00Z'), comments: [], nextId: 1 };
  const storage = {
    get: async (key) => structuredClone(map.get(key)),
    set: async (key, value) => void map.set(key, structuredClone(value)),
    list: async (prefix) => [...map.entries()].filter(([key]) => key.startsWith(prefix)).map(([, value]) => structuredClone(value)),
  };
  const jira = { comment: async (issueKey, body) => (state.comments.push({ issueKey, body }), commentOk) };
  const service = createService({ storage, jira, clock: () => state.now, newId: () => `id${state.nextId++}` });
  return { service, state, map };
}

const PAY1 = { projectKey: 'PAY', issueKey: 'PAY-1' };
const PAY2 = { projectKey: 'PAY', issueKey: 'PAY-2' };
const OPS1 = { projectKey: 'OPS', issueKey: 'OPS-1' };

test('raise stores a signal scoped to its issue, and the issue view only shows that issue', async () => {
  const { service } = setup();
  const raised = await service.raise(PAY1, { kind: 'pain', intensity: '4', note: 'Checkout down' }, 'acc-riya');
  assert.equal(raised.raisedBy, 'acc-riya');
  assert.equal(raised.levelName, 'Team');
  assert.ok(raised.escalatesAt);
  await service.raise(PAY2, { kind: 'pleasure', intensity: 2, note: '' }, 'acc-riya');
  const view = await service.issueSignals(PAY1);
  assert.equal(view.signals.length, 1);
  assert.equal(view.meter, -100);
});

test('raise rejects bad input', async () => {
  const { service } = setup();
  await assert.rejects(service.raise(PAY1, { kind: 'pain', intensity: 9 }, 'u'));
  await assert.rejects(service.raise(PAY1, { kind: 'joy', intensity: 3 }, 'u'));
});

test('acknowledge and resolve work only for a signal of the same issue', async () => {
  const { service } = setup();
  const raised = await service.raise(PAY1, { kind: 'pain', intensity: 3 }, 'u1');
  await assert.rejects(service.acknowledge(PAY2, raised.id, 'u2'), /not found/);
  const acknowledged = await service.acknowledge(PAY1, raised.id, 'u2');
  assert.equal(acknowledged.status, 'acknowledged');
  const resolved = await service.resolve(PAY1, raised.id, 'u2', 'rolled back');
  assert.equal(resolved.status, 'resolved');
  assert.equal(resolved.escalatesAt, null);
  await assert.rejects(service.resolve(PAY1, raised.id, 'u2'), /already resolved/);
});

test('escalator: moves overdue pain up, @mentions the new owner, leaves fresh, resolved and pleasure signals alone', async () => {
  const { service, state } = setup();
  await service.saveLadder([
    { name: 'Team', windowHours: 24, ownerAccountId: 'acc-riya' },
    { name: 'Program', windowHours: 48, ownerAccountId: 'acc-arjun' },
    { name: 'Leadership', ownerAccountId: 'acc-meera' },
  ]);
  const overdue = await service.raise(PAY1, { kind: 'pain', intensity: 3, note: 'Flaky deploys' }, 'u1');
  const toResolve = await service.raise(PAY2, { kind: 'pain', intensity: 3 }, 'u1');
  await service.resolve(PAY2, toResolve.id, 'u1');
  await service.raise(OPS1, { kind: 'pleasure', intensity: 5 }, 'u1');
  state.now += 2 * HOUR;
  const fresh = await service.raise(OPS1, { kind: 'pain', intensity: 3 }, 'u1');

  state.now += 23 * HOUR; // the first signal is 25 h old, the fresh one 23 h
  const summary = await service.runEscalator();
  assert.equal(summary.checked, 4);
  assert.deepEqual(summary.escalated.map((item) => item.id), [overdue.id]);
  assert.equal(state.comments.length, 1);
  const paragraph = state.comments[0].body.content[0].content[0].content;
  assert.ok(paragraph.some((node) => node.type === 'mention' && node.attrs.id === 'acc-arjun'));
  assert.ok(JSON.stringify(paragraph).includes('Flaky deploys'));

  // running again in the same hour changes nothing (idempotent)
  assert.equal((await service.runEscalator()).escalated.length, 0);
  const view = await service.issueSignals(OPS1);
  assert.equal(view.signals.find((signal) => signal.id === fresh.id).levelIndex, 0);
});

test('escalator counts comment failures but still saves the escalation', async () => {
  const { service, state } = setup({ commentOk: false });
  await service.raise(PAY1, { kind: 'pain', intensity: 5 }, 'u1');
  state.now += 7 * HOUR;
  const summary = await service.runEscalator();
  assert.equal(summary.escalated.length, 1);
  assert.equal(summary.commentFailures, 1);
  assert.equal((await service.issueSignals(PAY1)).signals[0].levelName, 'Program');
});

test('ops room groups by project with open pain per level', async () => {
  const { service, state } = setup();
  await service.raise(PAY1, { kind: 'pain', intensity: 5 }, 'u1');
  await service.raise(PAY2, { kind: 'pain', intensity: 2 }, 'u1');
  await service.raise(OPS1, { kind: 'pleasure', intensity: 3 }, 'u1');
  state.now += 7 * HOUR;
  await service.runEscalator();
  const room = await service.opsRoom();
  const pay = room.projects.find((project) => project.projectKey === 'PAY');
  assert.deepEqual(pay.openPainByLevel, [1, 1, 0]);
  assert.equal(room.projects.find((project) => project.projectKey === 'OPS').meter, 100);
  assert.ok(room.overallMeter < 0);
});

test('ladder validation', () => {
  assert.deepEqual(validateLadder(DEFAULT_LADDER).map((level) => level.windowHours), [24, 48, null]);
  assert.throws(() => validateLadder([{ name: 'Only' }]), /2 to 5/);
  assert.throws(() => validateLadder([{ name: 'A', windowHours: 0 }, { name: 'B' }]), /1 to 720/);
  assert.throws(() => validateLadder([{ name: '', windowHours: 5 }, { name: 'B' }]), /needs a name/);
});

test('a custom ladder changes the escalation windows', async () => {
  const { service, state } = setup();
  await service.saveLadder([{ name: 'Squad', windowHours: 2 }, { name: 'Tribe', windowHours: 4 }, { name: 'CTO' }]);
  await service.raise(PAY1, { kind: 'pain', intensity: 3 }, 'u1');
  state.now += 3 * HOUR;
  await service.runEscalator();
  assert.equal((await service.issueSignals(PAY1)).signals[0].levelName, 'Tribe');
});
