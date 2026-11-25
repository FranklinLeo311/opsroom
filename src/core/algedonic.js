/**
 * Algedonic signals: the core of Opsroom, with no Forge dependencies so it can be unit-tested.
 *
 * Stafford Beer's Project Cybersyn (Chile, 1971-73) let anyone on the factory floor send a "pain" signal
 * (Greek "algos") or a "pleasure" signal ("hedone"). A pain signal belongs first to the level where it was
 * raised. If that level does not resolve it within its time window, the signal automatically jumps one level
 * up the hierarchy, without anyone's permission. That is the mechanism implemented here.
 */

/** The default escalation ladder: each level has a time window (hours) before the signal jumps up. */
export const DEFAULT_LEVELS = [
  { key: 'team', name: 'Team', windowHours: 24 },
  { key: 'program', name: 'Program', windowHours: 48 },
  { key: 'leadership', name: 'Leadership', windowHours: null }, // the top level: no further escalation
];

/** Stronger pain shortens every window: intensity 5 escalates four times faster than intensity 3. */
const INTENSITY_WINDOW_FACTOR = { 1: 2, 2: 1.5, 3: 1, 4: 0.5, 5: 0.25 };

const HOUR_MS = 60 * 60 * 1000;

/** Creates a new signal object; throws on invalid input so bad data never reaches storage. */
export function createSignal({ id, kind, intensity, note, issueKey, projectKey, raisedBy, now, source = 'person' }) {
  if (kind !== 'pain' && kind !== 'pleasure') throw new Error('kind must be "pain" or "pleasure"');
  if (!Number.isInteger(intensity) || intensity < 1 || intensity > 5) throw new Error('intensity must be 1 to 5');
  const raisedAt = new Date(now).toISOString();
  return {
    id,
    kind,
    intensity,
    note: (note || '').trim().slice(0, 500),
    issueKey,
    projectKey,
    raisedBy,
    source, // 'person' (raised by someone) or 'cyberstride' (raised by the anomaly detector)
    raisedAt,
    status: 'open',
    levelIndex: 0,
    levelEnteredAt: raisedAt,
    history: [{ at: raisedAt, event: 'raised', levelIndex: 0, by: raisedBy }],
  };
}

/** How long the given level may hold this signal before it escalates, in ms (null = never escalates). */
export function windowMs(signal, levels = DEFAULT_LEVELS) {
  const level = levels[signal.levelIndex];
  if (!level || level.windowHours == null) return null;
  return level.windowHours * INTENSITY_WINDOW_FACTOR[signal.intensity] * HOUR_MS;
}

/** When the signal will escalate next (ISO string), or null when it can't (pleasure, closed, or top level). */
export function escalatesAt(signal, levels = DEFAULT_LEVELS) {
  if (signal.kind !== 'pain' || signal.status === 'resolved') return null;
  const window = windowMs(signal, levels);
  if (window == null) return null;
  return new Date(Date.parse(signal.levelEnteredAt) + window).toISOString();
}

/**
 * Moves an overdue signal up as many levels as its elapsed time allows (a signal left alone for a weekend can
 * pass two levels). Returns { signal, escalations }, where escalations lists the levels it reached. Pure: the
 * input is not modified.
 */
export function escalate(signal, now, levels = DEFAULT_LEVELS) {
  let current = signal;
  const escalations = [];
  for (;;) {
    const due = escalatesAt(current, levels);
    if (!due || Date.parse(due) > now) break;
    const nextIndex = current.levelIndex + 1;
    current = {
      ...current,
      levelIndex: nextIndex,
      levelEnteredAt: due, // the clock of the new level starts when the old one ran out, not when we noticed
      history: [...current.history, { at: due, event: 'escalated', levelIndex: nextIndex, by: 'opsroom' }],
    };
    escalations.push({ levelIndex: nextIndex, levelName: levels[nextIndex].name, at: due });
  }
  return { signal: current, escalations };
}

/** Acknowledging records who is on it, but does NOT stop the clock: only a resolution does (as in Cybersyn). */
export function acknowledge(signal, by, now) {
  if (signal.status === 'resolved') throw new Error('signal is already resolved');
  const at = new Date(now).toISOString();
  return {
    ...signal,
    status: 'acknowledged',
    acknowledgedBy: by,
    history: [...signal.history, { at, event: 'acknowledged', levelIndex: signal.levelIndex, by }],
  };
}

/** Resolves the signal and stops its clock; the resolution note is kept in the history. */
export function resolve(signal, by, now, note = '') {
  if (signal.status === 'resolved') throw new Error('signal is already resolved');
  const at = new Date(now).toISOString();
  return {
    ...signal,
    status: 'resolved',
    resolvedAt: at,
    resolvedBy: by,
    history: [...signal.history, { at, event: 'resolved', levelIndex: signal.levelIndex, by, note: note.trim().slice(0, 500) }],
  };
}

/**
 * The algedonic meter for a set of signals: open pain is weighted by intensity and by how high it has climbed
 * (pain that reached leadership hurts more), pleasure from the last 14 days pulls the needle back.
 * Returns a value from -100 (all pain) to +100 (all pleasure), or null when there are no signals at all.
 */
export function meter(signals, now) {
  const recentMs = 14 * 24 * HOUR_MS;
  let pain = 0;
  let pleasure = 0;
  for (const signal of signals) {
    if (signal.kind === 'pain' && signal.status !== 'resolved') pain += signal.intensity * (1 + signal.levelIndex);
    if (signal.kind === 'pleasure' && now - Date.parse(signal.raisedAt) <= recentMs) pleasure += signal.intensity;
  }
  if (pain + pleasure === 0) return signals.length ? 0 : null;
  return Math.round((100 * (pleasure - pain)) / (pleasure + pain));
}
