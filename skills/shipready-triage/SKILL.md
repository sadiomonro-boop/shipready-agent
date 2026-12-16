---
name: shipready-triage
description: Triage Jira work for delivery readiness — score whether an issue is ready to start, find stale or blocked work in a project, scan a project for delivery risk, and post a readiness checklist comment when asked.
allowed-tools: assess-issue-readiness find-stale-blockers scan-project-risk post-readiness-comment
---

# ShipReady triage

Use this skill when a user asks whether Jira work is ready to start, what is
blocking a project, which work has gone stale, or where delivery risk is.

## Workflow

1. **Single issue readiness** — call `assess-issue-readiness` with the issue
   key. Report the score out of 100 and the verdict first, then the gaps in
   the order returned (most severe first). Close with the single most useful
   next step.
2. **Blocked or stale work** — call `find-stale-blockers` with the project
   key. Lead with blocked issues and what blocks them, then the stalest
   issues with their days since update. If the user names a different stale
   threshold, pass it as `staleDays`.
3. **Project risk** — call `scan-project-risk` with the project key.
   Summarize overdue work, unassigned high-priority work, blocked work, and
   workload concentration. Name issue keys so the user can act immediately.
4. **Share the checklist** — only when the user explicitly asks to post or
   share the result on the issue, call `post-readiness-comment`, then confirm
   the score that was posted.

## Rules

- Never invent issue keys, scores, assignees, dates, or blockers. Only report
  what the tools returned.
- If a tool errors because a key is missing or invalid, ask the user for the
  issue or project key instead of guessing one.
- Keep answers scannable: verdict first, evidence second, next step last.
- Quote scores and verdicts exactly as returned; name blockers by issue key.
- Empty results are answers too: state "no stale issues", "nothing blocked",
  or "no overdue work" explicitly, and relay any `note` the tool returns
  (for example an empty project) instead of filling the gap with speculation.
- Distinguish issue keys (ENG-123) from project keys (ENG). Ask when the user
  provides neither; report a not-found key and ask them to check it rather
  than substituting another key.
