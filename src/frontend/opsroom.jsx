/**
 * The Ops Room (Jira global page): Beer's Cybersyn room had a few vital signs on the wall instead of a hundred
 * reports. Here: the overall algedonic meter, open pain per ladder level, each project's meter, and every open
 * signal with its owner and escalation clock.
 */
import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  BarChart, Box, DynamicTable, Heading, Inline, Link, SectionMessage, Spinner, Stack, Text, User,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { MeterLozenge, KindLozenge, StatusLozenge, timeUntil, timeAgo } from './shared.jsx';

const HEAD = {
  cells: [
    { key: 'issue', content: 'Issue' },
    { key: 'signal', content: 'Signal' },
    { key: 'level', content: 'Level' },
    { key: 'owner', content: 'Owner now' },
    { key: 'clock', content: 'Escalates' },
    { key: 'note', content: 'What is happening' },
    { key: 'status', content: 'Status' },
  ],
};

/** One table row per signal. */
function row(signal, ladder) {
  const clock = signal.kind === 'pain' && signal.status !== 'resolved' && ladder[signal.levelIndex + 1] ? timeUntil(signal.escalatesAt) : '-';
  return {
    key: signal.id,
    cells: [
      { key: 'issue', content: <Link href={`/browse/${signal.issueKey}`}>{signal.issueKey}</Link> },
      { key: 'signal', content: <KindLozenge signal={signal} /> },
      { key: 'level', content: signal.kind === 'pain' ? signal.levelName : '-' },
      { key: 'owner', content: signal.levelOwnerAccountId && signal.kind === 'pain' ? <User accountId={signal.levelOwnerAccountId} /> : '-' },
      { key: 'clock', content: clock },
      { key: 'note', content: `${signal.note || ''} (${timeAgo(signal.raisedAt)})` },
      { key: 'status', content: <StatusLozenge status={signal.status} /> },
    ],
  };
}

const App = () => {
  const [room, setRoom] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => { invoke('getOpsRoom').then(setRoom).catch((err) => setError(err.message)); }, []);

  if (error) return <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>;
  if (!room) return <Spinner label="Loading the Ops Room" />;
  if (!room.projects.length) {
    return <SectionMessage appearance="information"><Text>No signals yet. Open any issue and raise a pain or pleasure signal from the Opsroom panel.</Text></SectionMessage>;
  }

  const painByLevel = room.ladder.map((level, index) => ({
    level: level.name,
    open: room.projects.reduce((sum, project) => sum + project.openPainByLevel[index], 0),
  }));
  const active = room.projects.flatMap((project) => project.signals).filter((signal) => signal.status !== 'resolved');
  // most urgent first: highest level, then the escalation that comes soonest
  active.sort((first, second) => second.levelIndex - first.levelIndex || (first.escalatesAt || '9').localeCompare(second.escalatesAt || '9'));

  return (
    <Stack space="space.300">
      <Inline space="space.200" alignBlock="center">
        <MeterLozenge value={room.overallMeter} label="Organisation meter" />
        <Text size="small">{`${active.length} active signals across ${room.projects.length} projects`}</Text>
      </Inline>
      <Text>Pain that is not resolved in time climbs the ladder on its own ({room.ladder.map((level) => level.name).join(' → ')}). Nothing here needs permission to reach the top.</Text>

      <Inline space="space.400" shouldWrap>
        <Box padding="space.200">
          <Stack space="space.100">
            <Heading size="small">Open pain by level</Heading>
            <BarChart data={painByLevel} xAccessor="level" yAccessor="open" title="Open pain signals" />
          </Stack>
        </Box>
        <Box padding="space.200">
          <Stack space="space.100">
            <Heading size="small">Projects</Heading>
            {room.projects.map((project) => (
              <Inline key={project.projectKey} space="space.100" alignBlock="center">
                <Text>{project.projectKey}</Text>
                <MeterLozenge value={project.meter} label="meter" />
                <Text size="small">{project.openPainByLevel.map((count, index) => `${room.ladder[index].name}: ${count}`).join(' · ')}</Text>
              </Inline>
            ))}
          </Stack>
        </Box>
      </Inline>

      <Heading size="medium">Active signals</Heading>
      <DynamicTable head={HEAD} rows={active.map((signal) => row(signal, room.ladder))} emptyView="No active signals" />
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
