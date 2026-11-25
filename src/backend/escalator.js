/**
 * Scheduled trigger (hourly): escalates every overdue pain signal and @mentions the new level's owner on the issue.
 * Nobody has to approve an escalation, which is the point of Beer's algedonic loop.
 */
import { service } from './forge-adapters.js';

export async function run() {
  const summary = await service.runEscalator();
  console.log(`Escalator: ${summary.checked} checked, ${summary.escalated.length} escalated, ${summary.commentFailures} comment failures`);
  return summary;
}
