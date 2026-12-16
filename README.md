# ShipReady Agent

A Rovo agent for software teams that answers one question with evidence:
**is this work ready to start — and if not, exactly what is missing?**

Built on Atlassian Forge for Codegeist 2026 (Apps for Software Teams;
Best Agents — Rovo/Assignable agents; Best app with Atlassian MCP).

## What it does

ShipReady combines a `rovo:agent`, a reusable `rovo:skill`
(`shipready-triage`), a `rovo:mcp` server, a Jira issue panel (UI Kit)
showing the same score in context, and four Forge actions over live
Jira data:

| Action | Verb | What it returns |
|---|---|---|
| `assess-issue-readiness` | GET | 0–100 readiness score, verdict, and the specific gaps (description, acceptance criteria, assignee, estimate, priority, open blockers, breakdown, freshness) |
| `find-stale-blockers` | GET | Blocked issues (and what blocks them) plus issues with no update for N days |
| `scan-project-risk` | GET | Overdue work, unassigned high-priority work, blocked work, workload concentration |
| `post-readiness-comment` | CREATE | Posts the readiness checklist as a comment on the issue |

Scoring is deterministic rules over live Jira fields — no Forge LLM calls,
so every score is explainable and the app costs nothing extra to run.
The agent is instructed to ground every answer in tool results and never
invent issue keys, scores, or blockers. The issue panel and the agent run
the exact same scoring code (`src/readiness.js`), so the score you see on
an issue is the score the agent quotes in chat.

## Testing instructions (for judges)

### 1. Install

- Installation link: https://developer.atlassian.com/console/install/d2f7fc24-a3f0-4001-9e43-a35478707191?signature=AYABeDL28kEls4ZgheyCynKdYCgAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBioJyrIyaqEQ6g8HYStlP0QAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDFKcMsLLNQP2t0X8EwIBEIA7YinYpz2UPy9xs1GDg3fZZa67SjwUL%2FhDar2ebNpm729M7B2P3S7tAdbdwlhhrsfiM%2FkROwbnq2BZtxIAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHjT7RMF6KgNdhVOd8%2BtjsuAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQM4dyFcnoWbXPBlAm2AgEQgDs0c9uaAQnfoVhkWczbbVwIr92EUHAWvy9%2BDZrkpX4yZFW8uHefIzbYnqwQfl3KXcJiBhpT%2FcfkRZyA5wAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAYFYp%2F9HKLCrLTSr00ebokgAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAytolOWugmnyF3J7EECARCAO%2BoRuP1nN%2BrLihhfOtv35QSl3fr4rzSk9s4Smy9PtOjIlO%2BTXDQUj8vg%2BYp3LkOWPd%2F364MYrVoKiovUAgAAAAAMAAAQAAAAAAAAAAAAAAAAAHAButVI3p9fw0yH3A0rreX%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJrmz6kVs8vseGHagtlIxdZOHm3kE3lqu4KiWQYjOI6hLuxqzSXdDuIdCsPDbYfS%2Bb90wqyt3UoJXopA%2Bbg0ABleVI%3D&product=jira
- Open the link as a Jira site admin and approve the two scopes
  (`read:jira-work`, `write:jira-work` — the write scope is only used to
  post the checklist comment when a user explicitly asks).
- Your site needs Rovo enabled to chat with the agent; the issue panel
  works on any Jira Cloud site.

### 2. Enable the agent

1. In Jira, open **Rovo Chat**.
2. Pick **ShipReady Agent** from the agent list (if your site requires it,
   a site admin enables it under Rovo / Agents settings first).
3. The agent profile lists its four tools: Assess issue readiness, Find
   stale blockers, Scan project risk, Post readiness checklist.

### 3. Try it — example questions

Replace `ENG` / `ENG-123` with a real project and issue on your site:

- "Is ENG-123 ready to start?"
- "What is blocking the ENG project right now?"
- "Scan ENG for delivery risk"
- "Post the readiness checklist on ENG-123" (only posts when you ask)

Or open any issue and read the **ShipReady readiness** panel: score,
per-check breakdown, gaps to fix, and a one-click button to post the
checklist as a comment. Compare the panel score with the agent's answer
for the same issue — they match, because both run the same scoring code.

Edge cases worth trying: ask about a nonexistent issue (for example
"Is ZZ-999 ready to start?") — ShipReady reports it was not found instead
of inventing a score; scan an empty project — it says so explicitly.

### 4. Prepared demo data (what we tested with)

On our demo site we seeded a small project (`TD`, label `shipready-demo`)
covering the full range:

- A complete, ready story (detailed description, acceptance criteria,
  assignee, estimate, subtask) — scores **100/100, Ready to start**.
- A blocked, unassigned issue with no description, blocked by a linked
  issue — scores **15/100, Not ready**, and names its blocker.
- An overdue, unassigned, highest-priority issue — surfaced first by the
  project risk scan.
- A vague one-line issue — scored low with concrete gaps to fix.

To reproduce on your own site, create two issues, link one as blocking
the other, leave the blocked one unassigned with no description, and ask
ShipReady whether it is ready; then fill in description, acceptance
criteria, assignee, and estimate and ask again to watch the score rise.

## Develop

```bash
npm install
npm test          # readiness scoring unit tests (7 tests)
forge lint        # manifest + code lint
forge deploy      # deploy to the development environment
forge install --demo-site
```

## License

MIT
