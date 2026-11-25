/**
 * Opsroom application service: every use case of the app, written against two small ports so it can be tested
 * with in-memory fakes and run on Forge with the real ones:
 *   storage: { get(key), set(key, value), list(prefix) }   (Forge KVS in production)
 *   jira:    { comment(issueKey, adfBody), getIssue(issueKey) } (Jira REST as the app)
 */
import { createSignal, acknowledge, resolve, escalate, escalatesAt, meter } from '../core/algedonic.js';

const SIGNAL_PREFIX = 'signal:';
const LADDER_KEY = 'config:ladder';

/** The ladder used until an admin saves one: three levels, no named owners yet. */
export const DEFAULT_LADDER = [
  { key: 'team', name: 'Team', windowHours: 24, ownerAccountId: null },
  { key: 'program', name: 'Program', windowHours: 48, ownerAccountId: null },
  { key: 'leadership', name: 'Leadership', windowHours: null, ownerAccountId: null },
];

export function signalKey(signal) {
  return `${SIGNAL_PREFIX}${signal.projectKey}:${signal.issueKey}:${signal.id}`;
}

/** Checks an admin-entered ladder: 2 to 5 levels, names given, positive windows, only the top level open-ended. */
export function validateLadder(ladder) {
  if (!Array.isArray(ladder) || ladder.length < 2 || ladder.length > 5) throw new Error('The ladder needs 2 to 5 levels');
  return ladder.map((level, index) => {
    const name = String(level.name || '').trim();
    if (!name) throw new Error(`Level ${index + 1} needs a name`);
    const isTop = index === ladder.length - 1;
    const windowHours = isTop ? null : Number(level.windowHours);
    if (!isTop && !(windowHours > 0 && windowHours <= 24 * 30)) throw new Error(`${name}: the time window must be 1 to 720 hours`);
    return { key: level.key || name.toLowerCase().replace(/\W+/g, '-'), name, windowHours, ownerAccountId: level.ownerAccountId || null };
  });
}

export function createService({ storage, jira, clock = () => Date.now(), newId }) {
  const getLadder = async () => (await storage.get(LADDER_KEY)) || DEFAULT_LADDER;

  /** Adds what the UI needs: deadline, level name and owner. */
  const present = (signal, ladder) => ({
    ...signal,
    escalatesAt: escalatesAt(signal, ladder),
    levelName: ladder[signal.levelIndex]?.name ?? 'Top',
    levelOwnerAccountId: ladder[signal.levelIndex]?.ownerAccountId ?? null,
  });

  const listSignals = async ({ projectKey, issueKey } = {}) => {
    let prefix = SIGNAL_PREFIX;
    if (projectKey) prefix += `${projectKey}:`;
    if (projectKey && issueKey) prefix += `${issueKey}:`;
    const signals = await storage.list(prefix);
    return signals.sort((first, second) => second.raisedAt.localeCompare(first.raisedAt));
  };

  const findSignal = async (scope, id) => {
    const signal = (await listSignals(scope)).find((candidate) => candidate.id === id);
    if (!signal) throw new Error('Signal not found on this issue');
    return signal;
  };

  /** An ADF comment that @mentions the owner of the level the signal just reached, so Jira notifies them. */
  const escalationComment = (signal, escalation, ladder) => {
    const previous = ladder[escalation.levelIndex - 1];
    const owner = ladder[escalation.levelIndex].ownerAccountId;
    const content = [
      { type: 'text', text: 'Algedonic signal escalated to ', marks: [{ type: 'strong' }] },
      { type: 'text', text: escalation.levelName, marks: [{ type: 'strong' }] },
      { type: 'text', text: `: this pain signal (intensity ${signal.intensity}/5) was not resolved at ${previous.name} level in time. ` },
    ];
    if (owner) content.push({ type: 'mention', attrs: { id: owner } }, { type: 'text', text: ' it is yours now. ' });
    if (signal.note) content.push({ type: 'text', text: `Signal: "${signal.note}"`, marks: [{ type: 'em' }] });
    return { type: 'doc', version: 1, content: [{ type: 'panel', attrs: { panelType: 'error' }, content: [{ type: 'paragraph', content }] }] };
  };

  return {
    getLadder,

    async saveLadder(ladder) {
      const valid = validateLadder(ladder);
      await storage.set(LADDER_KEY, valid);
      return valid;
    },

    async issueSignals(scope) {
      const ladder = await getLadder();
      const signals = await listSignals(scope);
      return { signals: signals.map((signal) => present(signal, ladder)), meter: meter(signals, clock()), ladder };
    },

    async raise(scope, { kind, intensity, note }, accountId) {
      const ladder = await getLadder();
      const signal = createSignal({ id: newId(), kind, intensity: Number(intensity), note, ...scope, raisedBy: accountId, now: clock() });
      await storage.set(signalKey(signal), signal);
      return present(signal, ladder);
    },

    async acknowledge(scope, id, accountId) {
      const ladder = await getLadder();
      const updated = acknowledge(await findSignal(scope, id), accountId, clock());
      await storage.set(signalKey(updated), updated);
      return present(updated, ladder);
    },

    async resolve(scope, id, accountId, note) {
      const ladder = await getLadder();
      const updated = resolve(await findSignal(scope, id), accountId, clock(), note || '');
      await storage.set(signalKey(updated), updated);
      return present(updated, ladder);
    },

    /** The hourly job: escalate every overdue pain signal and comment on its issue. Returns a summary. */
    async runEscalator() {
      const ladder = await getLadder();
      const signals = await listSignals();
      const summary = { checked: signals.length, escalated: [], commentFailures: 0 };
      for (const signal of signals) {
        if (signal.kind !== 'pain' || signal.status === 'resolved') continue;
        const { signal: updated, escalations } = escalate(signal, clock(), ladder);
        if (!escalations.length) continue;
        await storage.set(signalKey(updated), updated);
        summary.escalated.push({ issueKey: signal.issueKey, id: signal.id, toLevel: updated.levelIndex });
        for (const escalation of escalations) {
          const ok = await jira.comment(signal.issueKey, escalationComment(signal, escalation, ladder));
          if (!ok) summary.commentFailures += 1;
        }
      }
      return summary;
    },

    /** The Ops Room: every signal grouped by project, with a meter per project and the open pain by level. */
    async opsRoom() {
      const ladder = await getLadder();
      const signals = await listSignals();
      const projects = {};
      for (const signal of signals) (projects[signal.projectKey] ||= []).push(signal);
      const now = clock();
      return {
        ladder,
        generatedAt: new Date(now).toISOString(),
        overallMeter: meter(signals, now),
        projects: Object.entries(projects).map(([projectKey, projectSignals]) => ({
          projectKey,
          meter: meter(projectSignals, now),
          openPainByLevel: ladder.map((level, index) =>
            projectSignals.filter((signal) => signal.kind === 'pain' && signal.status !== 'resolved' && signal.levelIndex === index).length),
          signals: projectSignals.map((signal) => present(signal, ladder)),
        })),
      };
    },

    /** Stores ready-made signals (used by the demo seeder); each must already be a full signal object. */
    async importSignals(signals) {
      for (const signal of signals) await storage.set(signalKey(signal), signal);
      return signals.length;
    },
  };
}
