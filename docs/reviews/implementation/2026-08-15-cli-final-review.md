# Independent CLI final review — 2026-08-15

Scope: the uncommitted remediation implementation across authentication, account/admin operations, messaging, reports, leaderboard, challenges, database schema, UI routes, and verification fixtures.

## OpenCode / DeepSeek V4

- The full-tree DeepSeek V4 Pro pass and a narrower V4 Pro pass reached their bounded CLI timeouts without output.
- An attached-file DeepSeek V4 Flash pass completed and reported one Important issue: `recentAccuracy` averaged all fetched completed tests while presenting the result as a seven-day signal.
- Resolution: `reports/service.ts` now filters both the accuracy average and the risk evidence count to the latest seven-day window. A red/green regression case covers old high scores plus recent low scores.

## Claude CLI

Claude reported one Critical and two Important issues:

1. Legacy stateless signed cookies survived password reset/change because only opaque database sessions could be revoked.
2. Approved deletion requests had no completion/anonymization transition.
3. Direct conversation creation was a check-then-create race without a unique participant-pair key.

Resolutions:

- Authentication and middleware now accept only opaque database-backed cookies; stale or legacy cookies reach the login page instead of creating an auth-page redirect loop.
- Admin deletion completion now claims an approved request atomically, blocks self/cross-organization completion, anonymizes identity, removes memberships, revokes sessions/tokens, redacts delivery records, disables preferences/media, and appends an audit event.
- Conversations now store a canonical nullable `directKey` with a unique database index. Concurrent creates replay the database winner after `P2002`.

## Regression evidence

- `source-safety.test.ts`: opaque-only authentication boundary.
- `admin/service.test.ts`: approved and single-organization deletion completion policy.
- `messages/service.test.ts` and `engagement-schema.test.ts`: canonical key and concurrent winner replay.
- `reports/service.test.ts`: seven-day accuracy evidence.

All findings above were independently verified against the code before remediation. Final full-suite evidence is recorded in the product requirements matrix and the task handoff.
