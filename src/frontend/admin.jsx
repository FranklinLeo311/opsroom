/**
 * Admin page: the escalation ladder. Each level has a name, an owner (who gets @mentioned when pain reaches it)
 * and a time window before unresolved pain jumps to the next level. The top level has no window.
 */
import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, Heading, Inline, Label, SectionMessage, Spinner, Stack, Text, Textfield, UserPicker,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const App = () => {
  const [ladder, setLadder] = useState(null);
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { invoke('getLadder').then(setLadder).catch((err) => setMessage({ type: 'error', text: err.message })); }, []);

  /** Changes one field of one level. */
  const update = (index, field, value) => setLadder((current) => current.map((level, position) => (position === index ? { ...level, [field]: value } : level)));

  const save = async () => {
    setBusy(true);
    setMessage(null);
    try {
      setLadder(await invoke('saveLadder', { ladder }));
      setMessage({ type: 'success', text: 'Ladder saved. The next hourly check uses it.' });
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  if (!ladder) return message ? <SectionMessage appearance="error"><Text>{message.text}</Text></SectionMessage> : <Spinner label="Loading" />;

  return (
    <Stack space="space.200">
      <Heading size="large">Opsroom escalation ladder</Heading>
      <Text>Stafford Beer's algedonic loop: unresolved pain moves up one level when its time window runs out. Stronger pain moves faster (intensity 5 = a quarter of the window, intensity 1 = double).</Text>
      {message ? <SectionMessage appearance={message.type}><Text>{message.text}</Text></SectionMessage> : null}
      {ladder.map((level, index) => {
        const isTop = index === ladder.length - 1;
        return (
          <Box key={level.key || index} padding="space.200" backgroundColor="color.background.neutral">
            <Stack space="space.100">
              <Heading size="small">{`Level ${index + 1}${isTop ? ' (top)' : ''}`}</Heading>
              <Label labelFor={`name-${index}`}>Level name</Label>
              <Textfield id={`name-${index}`} value={level.name} onChange={(event) => update(index, 'name', event.target.value)} />
              {isTop ? <Text>No time window: the top level keeps the signal.</Text> : (
                <Stack space="space.050">
                  <Label labelFor={`hours-${index}`}>Hours before unresolved pain moves up</Label>
                  <Textfield id={`hours-${index}`} type="number" value={String(level.windowHours ?? '')} onChange={(event) => update(index, 'windowHours', event.target.value)} />
                </Stack>
              )}
              <UserPicker
                name={`owner-${index}`}
                label="Owner (gets @mentioned)"
                defaultValue={level.ownerAccountId || undefined}
                onChange={(user) => update(index, 'ownerAccountId', user ? user.id : null)}
              />
            </Stack>
          </Box>
        );
      })}
      <Inline space="space.100">
        <Button appearance="primary" isDisabled={busy} onClick={save}>Save ladder</Button>
      </Inline>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
