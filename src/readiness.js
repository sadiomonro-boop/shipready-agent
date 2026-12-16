// Deterministic readiness scoring for Jira issues.
// No Forge LLM calls: scoring is plain rules over live Jira data, so the
// app costs the developer nothing to run and every score is explainable.

export function adfToText(node) {
  if (typeof node === 'string') return node;
  if (!node || typeof node !== 'object') return '';
  if (node.type === 'text') return node.text || '';
  const parts = (node.content || []).map(adfToText);
  const joined = parts.join(node.type === 'paragraph' || node.type === 'listItem' ? '\n' : ' ');
  return joined;
}

const ACCEPTANCE_HINTS = [
  'acceptance criteria',
  'given ',
  'when ',
  'then ',
  'definition of done',
  'done when',
  '- [ ]',
  'checklist',
];


// Real Jira link shape (verified live on the demo site, 15 Dec 2026,
// via JQL linkedIssues): on the BLOCKED issue, a "Blocks" link carries
// the blocker as inwardIssue (type.inward = "is blocked by" describes
// this issue's relation to that inward issue). On the blocker issue the
// same link carries the blocked issue as outwardIssue, which must NOT
// count as a blocker.
export function openBlockers(issue) {
  const links = issue.fields?.issuelinks || [];
  const blockers = [];
  for (const l of links) {
    const inward = (l.type?.inward || '').toLowerCase();
    const outward = (l.type?.outward || '').toLowerCase();
    let blocker = null;
    if (inward.includes('blocked by')) blocker = l.inwardIssue;
    else if (outward.includes('blocked by')) blocker = l.outwardIssue;
    if (
      blocker &&
      (blocker.fields?.status?.statusCategory?.key || '') !== 'done' &&
      !blockers.some((b) => b.key === blocker.key)
    ) {
      blockers.push(blocker);
    }
  }
  return blockers;
}

export function scoreIssue(issue, now = new Date()) {
  const f = issue.fields || {};
  const checks = [];
  const add = (key, label, points, max, detail) =>
    checks.push({ key, label, points, max, ok: points === max, detail });

  const description = adfToText(f.description).trim();
  add(
    'description',
    'Clear description',
    description.length >= 200 ? 20 : description.length >= 60 ? 12 : description.length > 0 ? 5 : 0,
    20,
    description.length === 0
      ? 'No description — nobody can tell what done looks like.'
      : `Description is ${description.length} characters.`
  );

  const lower = description.toLowerCase();
  const hasAcceptance = ACCEPTANCE_HINTS.some((h) => lower.includes(h));
  add(
    'acceptance',
    'Acceptance criteria',
    hasAcceptance ? 20 : 0,
    20,
    hasAcceptance
      ? 'Acceptance criteria or a checklist found in the description.'
      : 'No acceptance criteria found — add Given/When/Then or a checklist.'
  );

  add(
    'assignee',
    'Assignee',
    f.assignee ? 15 : 0,
    15,
    f.assignee ? `Assigned to ${f.assignee.displayName}.` : 'Unassigned — no owner yet.'
  );

  const estimate = f.timetracking?.originalEstimateSeconds || f.customfield_10016;
  add(
    'estimate',
    'Estimate',
    estimate ? 10 : 0,
    10,
    estimate ? 'Estimate is set.' : 'No estimate — size the work before starting.'
  );

  add(
    'priority',
    'Priority',
    f.priority ? 5 : 0,
    5,
    f.priority ? `Priority: ${f.priority.name}.` : 'Priority is not set.'
  );

  const blockers = openBlockers(issue);
  add(
    'blockers',
    'No open blockers',
    blockers.length === 0 ? 15 : 0,
    15,
    blockers.length === 0
      ? 'No unresolved blocking issues.'
      : `Blocked by ${blockers.map((b) => b.key).join(', ')}.`
  );

  const subtasks = f.subtasks || [];
  add(
    'breakdown',
    'Work breakdown',
    subtasks.length > 0 || (f.issuetype?.subtask ?? false) ? 5 : 0,
    5,
    subtasks.length > 0
      ? `${subtasks.length} subtask(s) break the work down.`
      : 'No subtasks — consider breaking large work down.'
  );

  const updated = f.updated ? new Date(f.updated) : null;
  const ageDays = updated ? Math.floor((now - updated) / 86400000) : null;
  add(
    'freshness',
    'Recent activity',
    ageDays === null ? 0 : ageDays <= 7 ? 10 : ageDays <= 30 ? 5 : 0,
    10,
    ageDays === null
      ? 'No update timestamp available.'
      : `Last updated ${ageDays} day(s) ago.`
  );

  const score = checks.reduce((sum, c) => sum + c.points, 0);
  const verdict =
    score >= 80 ? 'Ready to start' : score >= 55 ? 'Almost ready' : score >= 35 ? 'Not ready yet' : 'Not ready';
  const gaps = checks
    .filter((c) => !c.ok)
    .sort((a, b) => b.max - b.points - (a.max - a.points))
    .map((c) => ({ label: c.label, detail: c.detail, missingPoints: c.max - c.points }));

  return { score, verdict, checks, gaps };
}

export function summarizeRisk(issues, now = new Date()) {
  const open = issues.filter(
    (i) => (i.fields?.status?.statusCategory?.key || '') !== 'done'
  );
  const overdue = open.filter(
    (i) => i.fields?.duedate && new Date(i.fields.duedate) < now
  );
  const unassignedHigh = open.filter(
    (i) =>
      !i.fields?.assignee &&
      ['highest', 'high'].includes((i.fields?.priority?.name || '').toLowerCase())
  );
  const blocked = open.filter((i) => openBlockers(i).length > 0);
  const byAssignee = {};
  for (const i of open) {
    const name = i.fields?.assignee?.displayName || 'Unassigned';
    byAssignee[name] = (byAssignee[name] || 0) + 1;
  }
  const workload = Object.entries(byAssignee)
    .map(([assignee, openIssues]) => ({ assignee, openIssues }))
    .sort((a, b) => b.openIssues - a.openIssues);

  const brief = (i) => ({
    key: i.key,
    summary: i.fields?.summary || '',
    status: i.fields?.status?.name || '',
    priority: i.fields?.priority?.name || '',
    assignee: i.fields?.assignee?.displayName || null,
    dueDate: i.fields?.duedate || null,
    updated: i.fields?.updated || null,
  });

  return {
    openCount: open.length,
    overdue: overdue.map(brief),
    unassignedHighPriority: unassignedHigh.map(brief),
    blocked: blocked.map(brief),
    workload,
  };
}
