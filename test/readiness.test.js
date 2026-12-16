import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreIssue, summarizeRisk, adfToText } from '../src/readiness.js';

const now = new Date('2026-12-20T00:00:00Z');
const adf = (text) => ({
  type: 'doc',
  version: 1,
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});

test('adfToText extracts plain text', () => {
  assert.equal(adfToText(adf('Hello world')).trim(), 'Hello world');
  assert.equal(adfToText(null), '');
});

test('a complete issue scores ready', () => {
  const issue = {
    key: 'ENG-1',
    fields: {
      summary: 'Add export button',
      description: adf(
        'Users need to export reports as CSV from the dashboard so finance can reconcile monthly numbers without asking engineering for a database dump every time. ' +
          'Acceptance criteria: Given a report, when the user clicks Export, then a CSV downloads with the same columns as the screen.'
      ),
      assignee: { displayName: 'Sadio Crypto' },
      timetracking: { originalEstimateSeconds: 14400 },
      priority: { name: 'High' },
      issuelinks: [],
      subtasks: [{ key: 'ENG-2' }],
      updated: '2026-12-19T00:00:00Z',
    },
  };
  const result = scoreIssue(issue, now);
  assert.equal(result.score, 100);
  assert.equal(result.verdict, 'Ready to start');
  assert.equal(result.gaps.length, 0);
});

test('an empty blocked issue scores not ready with gaps', () => {
  const issue = {
    key: 'ENG-9',
    fields: {
      summary: 'Fix thing',
      description: null,
      assignee: null,
      priority: null,
      issuelinks: [
        {
          type: { name: 'Blocks', inward: 'is blocked by', outward: 'blocks' },
          inwardIssue: {
            key: 'ENG-3',
            fields: { status: { statusCategory: { key: 'indeterminate' } } },
          },
        },
      ],
      subtasks: [],
      updated: '2026-10-01T00:00:00Z',
    },
  };
  const result = scoreIssue(issue, now);
  assert.equal(result.score, 0);
  assert.equal(result.verdict, 'Not ready');
  assert.ok(result.gaps.some((g) => g.detail.includes('ENG-3')));
});

test('summarizeRisk finds overdue, unassigned high priority, blocked', () => {
  const issues = [
    {
      key: 'ENG-1',
      fields: {
        summary: 'Overdue',
        status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
        priority: { name: 'High' },
        assignee: { displayName: 'Sadio Crypto' },
        duedate: '2026-12-01',
        issuelinks: [],
      },
    },
    {
      key: 'ENG-2',
      fields: {
        summary: 'Unassigned urgent',
        status: { name: 'To Do', statusCategory: { key: 'new' } },
        priority: { name: 'Highest' },
        assignee: null,
        issuelinks: [
          {
            type: { name: 'Blocks', inward: 'is blocked by', outward: 'blocks' },
            inwardIssue: {
              key: 'ENG-1',
              fields: { status: { statusCategory: { key: 'indeterminate' } } },
            },
          },
        ],
      },
    },
    {
      key: 'ENG-3',
      fields: {
        summary: 'Done',
        status: { name: 'Done', statusCategory: { key: 'done' } },
        priority: { name: 'Low' },
        assignee: null,
        issuelinks: [],
      },
    },
  ];
  const risk = summarizeRisk(issues, now);
  assert.equal(risk.openCount, 2);
  assert.deepEqual(risk.overdue.map((i) => i.key), ['ENG-1']);
  assert.deepEqual(risk.unassignedHighPriority.map((i) => i.key), ['ENG-2']);
  assert.deepEqual(risk.blocked.map((i) => i.key), ['ENG-2']);
});

test('the blocker side of a Blocks link is not itself blocked', () => {
  // On the blocker issue Jira shows the blocked issue as outwardIssue.
  const issue = {
    key: 'ENG-3',
    fields: {
      summary: 'Provision credentials',
      description: null,
      assignee: { displayName: 'Sadio Crypto' },
      priority: { name: 'High' },
      issuelinks: [
        {
          type: { name: 'Blocks', inward: 'is blocked by', outward: 'blocks' },
          outwardIssue: {
            key: 'ENG-9',
            fields: { status: { statusCategory: { key: 'new' } } },
          },
        },
      ],
      subtasks: [],
      updated: '2026-12-19T00:00:00Z',
    },
  };
  const result = scoreIssue(issue, now);
  assert.ok(!result.gaps.some((g) => g.label === 'No open blockers'));
});

test('empty project risk is all zeros, not an error', () => {
  const risk = summarizeRisk([], now);
  assert.equal(risk.openCount, 0);
  assert.deepEqual(risk.overdue, []);
  assert.deepEqual(risk.workload, []);
});

test('plain-string description and done/duplicate blockers are handled', () => {
  assert.equal(adfToText('plain text'), 'plain text');
  const link = (key, cat) => ({
    type: { name: 'Blocks', inward: 'is blocked by', outward: 'blocks' },
    inwardIssue: { key, fields: { status: { statusCategory: { key: cat } } } },
  });
  const issue = {
    key: 'ENG-5',
    fields: {
      summary: 'x',
      description: 'Acceptance criteria: done when it works. ' + 'detail '.repeat(30),
      assignee: { displayName: 'Sadio Crypto' },
      priority: { name: 'Medium' },
      issuelinks: [link('ENG-1', 'done'), link('ENG-2', 'new'), link('ENG-2', 'new')],
      subtasks: [],
      updated: '2026-12-19T00:00:00Z',
    },
  };
  const result = scoreIssue(issue, now);
  const gap = result.gaps.find((g) => g.label === 'No open blockers');
  assert.equal(gap.detail, 'Blocked by ENG-2.');
});
