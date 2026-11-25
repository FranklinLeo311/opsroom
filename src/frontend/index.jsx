/**
 * Issue panel: raise a pain or pleasure signal on this issue, see where each signal sits on the escalation
 * ladder, who owns it now and how long until it jumps up, and acknowledge or resolve it.
 */
import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, ButtonGroup, Heading, Inline, Lozenge, RadioGroup, SectionMessage, Select, Spinner, Stack, Text, TextArea, User,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { MeterLozenge, KindLozenge, StatusLozenge, timeUntil, timeAgo } from './shared.jsx';

const INTENSITY_OPTIONS = [1, 2, 3, 4, 5].map((value) => ({ label: `${value} - ${['barely', 'mild', 'real', 'serious', 'critical'][value - 1]}`, value }));

/** One signal: kind, intensity, level, owner, clock, note, and its actions. */
function SignalRow({ signal, ladder, onAction, busy }) {
  const isPain = signal.kind === 'pain';
  const clock = timeUntil(signal.escalatesAt);
  const nextLevel = ladder[signal.levelIndex + 1];
  return (
    <Box testId={`signal-${signal.id}`} padding="space.100" backgroundColor={isPain ? 'color.background.danger' : 'color.background.success'}>
      <Stack space="space.050">
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <KindLozenge signal={signal} />
          {isPain ? <Lozenge appearance="moved">{`${signal.levelName} level (${signal.levelIndex + 1}/${ladder.length})`}</Lozenge> : null}
          <StatusLozenge status={signal.status} />
          <Text size="small">{timeAgo(signal.raisedAt)}</Text>
        </Inline>
        {signal.note ? <Text>{signal.note}</Text> : null}
        <Inline space="space.050" alignBlock="center" shouldWrap>
          <Text size="small">Raised by</Text>
          <User accountId={signal.raisedBy} />
        </Inline>
        {isPain && signal.levelOwnerAccountId ? (
          <Inline space="space.050" alignBlock="center" shouldWrap>
            <Text size="small">Owner now</Text>
            <User accountId={signal.levelOwnerAccountId} />
          </Inline>
        ) : null}
        {isPain && clock && nextLevel && signal.status !== 'resolved' ? (
          <Text size="small">{clock === 'overdue' ? `Overdue: moving to ${nextLevel.name} within the hour.` : `Moves to ${nextLevel.name} ${clock} unless resolved.`}</Text>
        ) : null}
        {signal.status !== 'resolved' ? (
          <ButtonGroup>
            {signal.status === 'open' && isPain ? <Button testId={`ack-${signal.id}`} isDisabled={busy} onClick={() => onAction('acknowledgeSignal', signal.id)}>I'm on it</Button> : null}
            <Button testId={`resolve-${signal.id}`} isDisabled={busy} appearance="primary" onClick={() => onAction('resolveSignal', signal.id)}>Resolve</Button>
          </ButtonGroup>
        ) : null}
      </Stack>
    </Box>
  );
}

/** Merges a server response with what is on screen, so a lagging storage list never undoes a change the user just made. */
function mergeFresh(current, fresh) {
  if (!current) return fresh;
  const byId = new Map(fresh.signals.map((signal) => [signal.id, signal]));
  const recentMs = 5 * 60 * 1000;
  for (const local of current.signals) {
    const server = byId.get(local.id);
    if (!server && Date.now() - Date.parse(local.raisedAt) < recentMs) byId.set(local.id, local);
    else if (server && local.history.length > server.history.length) byId.set(local.id, local);
  }
  const signals = [...byId.values()].sort((first, second) => second.raisedAt.localeCompare(first.raisedAt));
  return { ...fresh, signals };
}

const App = () => {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [kind, setKind] = useState('pain');
  const [intensity, setIntensity] = useState(INTENSITY_OPTIONS[2]);
  const [note, setNote] = useState('');

  /** Loads the issue's signals; a fresher copy already on screen (more history, or just raised) wins over a lagging list. */
  const load = useCallback(() => invoke('getIssueSignals').then((fresh) => setData((current) => mergeFresh(current, fresh)))
    .catch((err) => setError(err.message)), []);
  useEffect(() => { load(); }, [load]);

  /**
   * Runs a resolver and shows its result at once: the returned signal replaces (or is added to) the list, because
   * the stored list can take a moment to include a brand-new signal. A quiet reload a little later refreshes the meter.
   */
  const act = async (name, payload) => {
    setBusy(true);
    setError(null);
    try {
      const changed = await invoke(name, payload);
      setData((current) => {
        const others = current.signals.filter((signal) => signal.id !== changed.id);
        return { ...current, signals: [changed, ...others].sort((first, second) => second.raisedAt.localeCompare(first.raisedAt)) };
      });
      setTimeout(load, 2500);
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const raise = async () => {
    if (await act('raiseSignal', { kind, intensity: intensity.value, note })) setNote('');
  };

  if (!data && !error) return <Spinner label="Loading signals" />;
  const open = data ? data.signals.filter((signal) => signal.status !== 'resolved') : [];
  const closed = data ? data.signals.filter((signal) => signal.status === 'resolved') : [];
  const firstLevel = data?.ladder?.[0];

  return (
    <Stack space="space.200">
      {error ? <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage> : null}
      {data ? <MeterLozenge value={data.meter} /> : null}

      {open.length ? <Heading size="small">Active signals</Heading> : null}
      {open.map((signal) => (
        <SignalRow key={signal.id} signal={signal} ladder={data.ladder} onAction={(name, id) => act(name, { id })} busy={busy} />
      ))}
      {closed.length ? <Text size="small">{`${closed.length} resolved signal(s) on this issue.`}</Text> : null}

      <Stack space="space.100">
        <Heading size="small">Raise a signal</Heading>
        <RadioGroup
          name="kind"
          value={kind}
          onChange={(event) => setKind(event.target.value)}
          options={[{ label: 'Pain: something is wrong here', value: 'pain' }, { label: 'Pleasure: something went well', value: 'pleasure' }]}
        />
        <Select inputId="intensity" options={INTENSITY_OPTIONS} value={intensity} onChange={setIntensity} />
        <TextArea placeholder="What is happening? (optional)" value={note} onChange={(event) => setNote(event.target.value)} />
        <Button appearance={kind === 'pain' ? 'danger' : 'primary'} isDisabled={busy} onClick={raise}>
          {kind === 'pain' ? 'Send pain signal' : 'Send pleasure signal'}
        </Button>
        {firstLevel ? (
          <Text size="small">{`A pain signal belongs to ${firstLevel.name} first. If nobody resolves it in time it climbs the ladder on its own: ${data.ladder.map((level) => level.name).join(' → ')}.`}</Text>
        ) : null}
      </Stack>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
