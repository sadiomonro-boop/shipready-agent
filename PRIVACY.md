# Privacy Policy — ShipReady Agent

ShipReady Agent is a Forge app for Jira, published by Sadio Crypto for
Codegeist 2026.

- The app reads Jira issue and project data (summary, status, priority,
  assignee, description, issue links, subtasks, due date, timestamps,
  estimates) only to compute readiness scores and risk summaries in
  response to a user request.
- The app does not store personal data. It keeps no database, logs no
  issue content, and sends no data to any external server. All processing
  happens inside Atlassian Forge.
- The only write operation is posting a readiness checklist comment on an
  issue, and only when a user explicitly asks for it.
- No Forge LLM calls are made by the app; scoring is deterministic rules
  over live Jira fields.
- Scopes requested: `read:jira-work`, `write:jira-work`.

Questions: sadiocrypto@gmail.com
