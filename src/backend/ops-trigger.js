/**
 * Web trigger for testing and demo set-up only: run the escalator now, load demo signals, read or clear the
 * stored signals. It is switched off unless the encrypted Forge variable OPSROOM_OPS_TOKEN is set, and every
 * call must send that token in the X-Opsroom-Token header.
 */
import { service, forgeStorage } from './forge-adapters.js';

function reply(statusCode, body) {
  return { statusCode, headers: { 'Content-Type': ['application/json'] }, body: JSON.stringify(body) };
}

export async function run(request) {
  const expected = process.env.OPSROOM_OPS_TOKEN;
  const given = request.headers?.['x-opsroom-token']?.[0];
  if (!expected || given !== expected) return reply(404, { error: 'not found' });

  const { action, signals, ladder } = JSON.parse(request.body || '{}');
  switch (action) {
    case 'escalate':
      return reply(200, await service.runEscalator());
    case 'import':
      return reply(200, { imported: await service.importSignals(signals || []) });
    case 'ladder':
      return reply(200, { ladder: await service.saveLadder(ladder) });
    case 'state':
      return reply(200, { ladder: await service.getLadder(), signals: await forgeStorage.list('signal:') });
    case 'clear-signals': {
      const all = await forgeStorage.list('signal:');
      for (const signal of all) await forgeStorage.delete(`signal:${signal.projectKey}:${signal.issueKey}:${signal.id}`);
      return reply(200, { cleared: all.length });
    }
    default:
      return reply(400, { error: `unknown action ${action}` });
  }
}
