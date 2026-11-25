# Opsroom: Cybersyn's pain signals for Jira

An Atlassian Forge app for Jira. Anyone can raise a **pain signal** on an issue. If the level that owns it does not
fix it in time, the signal **climbs the ladder by itself** (Team, then Program, then Leadership), and nobody
has to give permission.

Demo video: https://youtu.be/ngZXKPPlvK8

## The old idea behind it

In 1971 Chile started **Project Cybersyn**. The British cybernetician **Stafford Beer** designed it to run a
national economy in real time from one operations room. The 1973 coup ended it after about two years, and it was
never finished.

One of Beer's mechanisms was the **algedonic signal** (Greek *algos*, pain, and *hedone*, pleasure). A worker on
the factory floor could send a pain signal. If the level that owned it did not resolve it within a set time, the
signal automatically jumped one level up the hierarchy. Problems could not stay buried in the middle.

Software teams have the same problem: a blocker that everybody knows about, but nobody above the team hears about
until it is too late. Opsroom brings Beer's mechanism into Jira.

| Cybersyn | Opsroom in Jira |
|---|---|
| Pain / pleasure signal from the shop floor | **Opsroom signals** panel on every issue: pain or pleasure, intensity 1 to 5, a short note |
| Each level gets a time window, then the signal jumps up | **Escalation ladder**: Team 24 h, then Program 48 h, then Leadership. An hourly scheduled trigger moves overdue signals up |
| Stronger pain travels faster | Intensity scales the window: intensity 5 escalates 4x faster than intensity 3, intensity 1 twice as slowly |
| No permission needed to reach the top | The escalation adds a Jira comment that @mentions the new level's owner, so Jira notifies them |
| The operations room with a few vital signs | **Ops Room** global page: the organisation's algedonic meter, open pain by level, per-project meters, and every active signal with its owner and its clock |
| The hierarchy is configured once | **Opsroom ladder** admin page: level names, owners (user picker) and time windows |

"I'm on it" shows ownership, but it does not stop the clock. Only resolving the signal stops it.

## What is in the app

| Module | What it does |
|---|---|
| `jira:issuePanel` / `jira:issueContext` | Raise, acknowledge and resolve signals on an issue; shows the signal's level, owner, clock and history |
| `jira:globalPage` "Ops Room" | Organisation-wide view of all open signals |
| `jira:adminPage` "Opsroom ladder" | Configure the escalation ladder |
| `scheduledTrigger` (hourly) | Escalates overdue signals and writes the @mention comment |

Data is kept in Forge storage (KVS). The app calls only Jira's own APIs (`read:jira-work`, `write:jira-work`,
`read:jira-user`, `storage:app`) and has no remote back end, so all data stays inside Atlassian.

## Code layout

- `src/core/algedonic.js`: the mechanism (signals, windows, intensity factor, multi-level catch-up, meter). Pure
  JavaScript, no Forge imports.
- `src/backend/service.js`: application service over two ports (storage, Jira); `forge-adapters.js` implements them
  with Forge KVS and `@forge/api`.
- `src/backend/resolvers.js`, `escalator.js`: Forge entry points.
- `src/frontend/*.jsx`: UI Kit (`@forge/react`) screens.
- `test/`: 17 unit and service tests with in-memory fakes (`npm test`).

## Run it

```
npm install
npm test
forge deploy
forge install            # pick Jira and your site
```

`manifest.dev.yml` is the development manifest. It adds a token-protected web trigger that was used only to seed
the demo site, and it is not part of the submitted app.

## What's next

- **Cyberstride**: Beer's daily forecasting, on Jira flow metrics (cycle time, WIP age, reopen rate). An anomaly
  becomes a machine-raised pain signal before it turns into a crisis.
- **Rovo agent "Stafford"**: explains why a signal fired, drafts the escalation note, and answers "which teams are
  in pain and why?".
- A **Cyberfolk** dial: one-click "how is it going" on sprints, feeding the meter.

## License

MIT
