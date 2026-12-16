import api, { route } from '@forge/api';
import { scoreIssue, summarizeRisk, openBlockers } from './readiness.js';

const ISSUE_FIELDS =
  'summary,status,priority,assignee,description,issuelinks,subtasks,duedate,updated,created,timetracking,issuetype,labels,customfield_10016';

async function getIssue(issueKey) {
  const res = await api
    .asApp()
    .requestJira(route`/rest/api/3/issue/${issueKey}?fields=${ISSUE_FIELDS}`, {
      headers: { Accept: 'application/json' },
    });
  if (res.status === 404) {
    throw new Error(`Issue ${issueKey} was not found. Check the issue key and try again.`);
  }
  if (!res.ok) {
    throw new Error(`Jira request failed (${res.status}) for issue ${issueKey}`);
  }
  return res.json();
}

async function searchIssues(jql, maxResults = 50) {
  const res = await api.asApp().requestJira(route`/rest/api/3/search/jql`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ jql, maxResults, fields: ISSUE_FIELDS.split(',') }),
  });
  if (!res.ok) {
    throw new Error(
      `Jira search failed (${res.status}). Check that the project key exists and you can access it.`
    );
  }
  const data = await res.json();
  return data.issues || [];
}

function cleanKey(value, label) {
  const key = String(value || '').trim().toUpperCase();
  const isIssue = label === 'issue key';
  const pattern = isIssue ? /^[A-Z][A-Z0-9_]*-\d+$/ : /^[A-Z][A-Z0-9_]*$/;
  if (!pattern.test(key)) {
    throw new Error(
      `Please provide a valid ${label}, for example ${isIssue ? 'ENG-123' : 'ENG'}.`
    );
  }
  return key;
}

export async function assessIssueReadiness(payload) {
  const issueKey = cleanKey(payload?.issueKey, 'issue key');
  const issue = await getIssue(issueKey);
  const { score, verdict, checks, gaps } = scoreIssue(issue);
  return {
    issueKey,
    summary: issue.fields?.summary || '',
    status: issue.fields?.status?.name || '',
    assignee: issue.fields?.assignee?.displayName || null,
    score,
    verdict,
    gaps,
    checks: checks.map(({ label, points, max, ok, detail }) => ({ label, points, max, ok, detail })),
  };
}

export async function findStaleBlockers(payload) {
  const projectKey = cleanKey(payload?.projectKey, 'project key');
  const staleDays = Math.min(Math.max(Number(payload?.staleDays) || 7, 1), 90);
  const issues = await searchIssues(
    `project = ${projectKey} AND statusCategory != Done ORDER BY updated ASC`
  );
  const now = new Date();
  const stale = [];
  const blocked = [];
  for (const issue of issues) {
    const updated = issue.fields?.updated ? new Date(issue.fields.updated) : null;
    const ageDays = updated ? Math.floor((now - updated) / 86400000) : null;
    const brief = {
      key: issue.key,
      summary: issue.fields?.summary || '',
      status: issue.fields?.status?.name || '',
      assignee: issue.fields?.assignee?.displayName || null,
      daysSinceUpdate: ageDays,
    };
    if (ageDays !== null && ageDays >= staleDays) stale.push(brief);
    const blockers = openBlockers(issue).map((b) => b.key);
    if (blockers.length > 0) blocked.push({ ...brief, blockedBy: blockers });
  }
  return {
    projectKey,
    staleDays,
    scanned: issues.length,
    blocked,
    stale,
    note:
      issues.length === 0
        ? `No open issues found in ${projectKey} — nothing is blocked or stale.`
        : blocked.length === 0 && stale.length === 0
          ? `No blocked or stale (>${staleDays} days) open issues in ${projectKey}.`
          : null,
  };
}

export async function scanProjectRisk(payload) {
  const projectKey = cleanKey(payload?.projectKey, 'project key');
  const issues = await searchIssues(
    `project = ${projectKey} ORDER BY priority DESC, updated ASC`,
    100
  );
  const risk = summarizeRisk(issues);
  return {
    projectKey,
    scanned: issues.length,
    ...risk,
    note:
      issues.length === 0
        ? `No issues found in ${projectKey} — check the project key, or the project is empty.`
        : risk.openCount === 0
          ? `All scanned issues in ${projectKey} are done — no open delivery risk.`
          : null,
  };
}

export async function postReadinessComment(payload) {
  const issueKey = cleanKey(payload?.issueKey, 'issue key');
  const result = await assessIssueReadiness({ issueKey });
  const lines = [
    `ShipReady readiness check: ${result.score}/100 — ${result.verdict}.`,
    ...(result.gaps.length === 0
      ? ['No gaps found. This issue is ready to start.']
      : [
          'Gaps to fix before starting:',
          ...result.gaps.map((g) => `- ${g.label}: ${g.detail}`),
        ]),
  ];
  const body = {
    body: {
      type: 'doc',
      version: 1,
      content: lines.map((text) => ({
        type: 'paragraph',
        content: [{ type: 'text', text }],
      })),
    },
  };
  const res = await api
    .asApp()
    .requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  if (!res.ok) {
    throw new Error(`Posting the comment failed (${res.status})`);
  }
  return { issueKey, score: result.score, verdict: result.verdict, commented: true };
}

// Jira issue panel resolver — reuses the same scoring as the Rovo actions.
// Implemented directly instead of @forge/resolver: that package's CJS
// default export broke under the Forge bundler (15 Dec 2026,
// "resolver_out_namespaceObject is not a constructor") and took down
// every function in the bundle, including the Rovo actions.
const panelFunctions = {
  getReadiness: async (req) => {
    const issueKey = req.context?.extension?.issue?.key;
    if (!issueKey) throw new Error('No issue in context.');
    return assessIssueReadiness({ issueKey });
  },
  postChecklist: async (req) => {
    const issueKey = req.context?.extension?.issue?.key;
    if (!issueKey) throw new Error('No issue in context.');
    return postReadinessComment({ issueKey });
  },
};

export async function handler({ call, context }) {
  const fn = panelFunctions[call?.functionKey];
  if (!fn) throw new Error(`Resolver has no definition for '${call?.functionKey}'.`);
  return fn({ payload: call.payload || {}, context });
}
