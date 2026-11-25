/**
 * The real implementations of the service's ports on Forge: KVS storage and Jira REST (as the app).
 * Kept tiny on purpose: all behaviour lives in service.js, which is tested with fakes.
 */
import api, { route } from '@forge/api';
import { kvs, WhereConditions } from '@forge/kvs';
import { randomUUID } from 'node:crypto';
import { createService } from './service.js';

export const forgeStorage = {
  get: (key) => kvs.get(key),
  set: (key, value) => kvs.set(key, value),
  delete: (key) => kvs.delete(key),
  /** Every value whose key starts with the prefix, following the cursor pages. */
  async list(prefix) {
    const values = [];
    let cursor;
    do {
      let query = kvs.query().where('key', WhereConditions.beginsWith(prefix)).limit(100);
      if (cursor) query = query.cursor(cursor);
      const page = await query.getMany();
      values.push(...page.results.map((result) => result.value));
      cursor = page.nextCursor;
    } while (cursor);
    return values;
  },
};

export const forgeJira = {
  /** Adds an ADF comment to the issue; returns true when Jira accepted it. */
  async comment(issueKey, adfBody) {
    const response = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ body: adfBody }),
    });
    if (!response.ok) console.error(`Comment on ${issueKey} failed: ${response.status} ${await response.text()}`);
    return response.ok;
  },
};

/** The service wired to Forge. */
export const service = createService({ storage: forgeStorage, jira: forgeJira, newId: randomUUID });
