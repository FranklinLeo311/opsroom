# Opsroom privacy policy

Last updated: 24 November 2026

Opsroom is an Atlassian Forge app for Jira, made by Franklin Leo as an entry for Atlassian Codegeist 2026. This page
explains what data the app uses and where it is kept.

## What Opsroom stores

When people use Opsroom on a Jira site, the app stores:

- **Signals:** the kind (pain or pleasure), the intensity (1 to 5), the note the person typed, the Jira issue and
  project key, the times it was raised, escalated, acknowledged or resolved, and its current level.
- **Atlassian account IDs:** of the people who raised, acknowledged or resolved a signal, and of the owners an
  admin chooses for each level of the escalation ladder.
- **The escalation ladder:** level names, time windows and owners.

Opsroom does **not** store names, email addresses, passwords or any other profile data. Jira shows names from the
account IDs when the page is displayed.

## Where the data is kept

All data is kept in **Forge storage**, which is hosted by Atlassian and belongs to the Jira site where the app is
installed. Opsroom has no servers of its own and sends **no data outside Atlassian**: it calls only Jira's own APIs.
The app is eligible for Atlassian's "Runs on Atlassian" program.

## What the app does in Jira

- It reads issues and users to show signals and owners.
- When a signal escalates, it adds a comment to the issue that @mentions the new level's owner, so Jira notifies
  them.

## Who can see the data

Only people who can open the Jira site where Opsroom is installed. The developer cannot see or access the data.

## Deleting data

Uninstalling Opsroom from a Jira site removes the app's Forge storage for that site, as described in Atlassian's
Forge documentation. Resolved signals and comments already posted to Jira issues stay in Jira and can be deleted
there like any other comment.

## Contact

For questions about this policy, open an issue in this repository or contact the developer through the Atlassian
developer console listing.
