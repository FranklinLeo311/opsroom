/**
 * Resolvers called by the UI (issue panel, Ops Room page, admin page). The issue and the user always come from
 * the Forge context, never from the payload, so nobody can act on another issue or as someone else.
 */
import Resolver from '@forge/resolver';
import { service } from './forge-adapters.js';

const resolver = new Resolver();

/** The issue and project the panel is showing. */
function issueScope(context) {
  const { issue, project } = context.extension;
  return { issueKey: issue.key, projectKey: project.key };
}

resolver.define('getIssueSignals', ({ context }) => service.issueSignals(issueScope(context)));
resolver.define('raiseSignal', ({ payload, context }) => service.raise(issueScope(context), payload, context.accountId));
resolver.define('acknowledgeSignal', ({ payload, context }) => service.acknowledge(issueScope(context), payload.id, context.accountId));
resolver.define('resolveSignal', ({ payload, context }) => service.resolve(issueScope(context), payload.id, context.accountId, payload.note));
resolver.define('getOpsRoom', () => service.opsRoom());
resolver.define('getLadder', () => service.getLadder());
// The admin page module is only shown to Jira admins, so saving the ladder needs no extra check here.
resolver.define('saveLadder', ({ payload }) => service.saveLadder(payload.ladder));

export const handler = resolver.getDefinitions();
