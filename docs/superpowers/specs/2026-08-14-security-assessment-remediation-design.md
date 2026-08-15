# LinguaLoop Security and Assessment Remediation Design

**Date:** 2026-08-14
**Status:** Approved after independent Claude CLI review
**Scope:** Authentication, tenant isolation, test assignment access, attempt persistence, privacy enforcement, teacher-only AI authorization, and development quality gates.

## Objective

Remove the production-blocking authorization and assessment-integrity defects found in the 2026-08-14 repository review while preserving LinguaLoop's current learner, teacher, and administrator flows.

The implementation must make privileged access server-assigned, fail closed when tenant context is missing, enforce assignment recipients consistently, persist every submitted answer, and make attempt limits and timers server-authoritative. It must also leave the build, unit tests, and end-to-end flows reproducible from the repository.

## Non-goals

- Building the planned teacher invitation, class-management, or organization-switching UI.
- Building the full manual-grading teacher interface. This change persists reviewable answers and grading state so that interface can be built safely later.
- Replacing signed-cookie authentication with a third-party identity provider.
- Replacing the current stateless session token with the specification's server-side `AuthSession` model, rotation, and revocation. This remains required before production launch.
- Implementing durable authentication rate limiting. Generic credential errors are included here, but registration/sign-in throttling remains required before production launch and must use shared storage rather than a per-process counter.
- Migrating SQLite development data to PostgreSQL.
- Redesigning the existing visual system or route hierarchy.

## Design decisions

### 1. Public registration cannot assign privileged roles

The public registration form will create learner accounts only. The server action will no longer accept a role from the browser, and the role selector will be removed from the form. New public learners may continue to join the seeded demo class so the current first-run experience remains usable.

Teacher and administrator identities remain provisioned by the seed or a future administrator/invitation flow. Until that flow exists, there is intentionally no public path for creating a teacher.

Login errors will use one generic invalid-credentials message so account existence is not disclosed. This is a small security correction in the same authentication boundary.

### 2. Session signing fails closed in production

Session token signing and verification will obtain the secret through one environment helper that can run in both Node and middleware runtimes.

- In `production`, `SESSION_SECRET` must exist and contain at least 32 characters; otherwise token operations throw a configuration error.
- In `development` and `test`, the existing deterministic fallback remains available for local setup and tests.
- The web environment schema will express the same rule rather than defining a production-capable fallback independently.

This removes the possibility that a deployment silently signs sessions with a public constant.

### 3. Teaching context is explicit and tenant-scoped

A server-only `requireTeachingContext()` helper will resolve an authenticated teacher or administrator together with a concrete teacher/admin membership and its class and organization. It will never represent a missing class with `undefined` in a Prisma filter. Administrator-only pages use the same membership source with an explicit admin-role check and organization scope.

Teacher pages and mutations that need class or organization scope will call this helper instead of independently selecting a membership. Teacher settings and item, lesson, test, level-scheme, dashboard, and AI preparation operations will therefore share one authorization rule.

For the current UI, the active teaching membership is selected deterministically by role priority (`admin` before `teacher`) and stable membership ID. Multi-class switching remains a separate feature, but every request is scoped to the selected membership and can never widen into a global query. Organization-admin counts are filtered through that membership's organization; a tenant admin is not treated as a platform-wide administrator.

`getSessionUser()` will stop relying on lexicographic role ordering. Its capabilities and authorization role are derived exclusively from memberships, as required by the project specification; `User.role` may remain only as non-authoritative profile/default-mode data. Memberships use explicit role ranking and deterministic ID ordering so dual-role identities receive stable capabilities and redirects.

An authenticated identity with no usable membership is sent to a minimal no-access state with logout, never into a redirect loop and never into a tenant page. Learner pages similarly require a concrete learner membership rather than trusting `SessionUser.role`.

### 4. Test assignment access has one policy

A server-only assignment-access function will resolve a learner's accessible assignment. Both page reads and server actions will use it. An assignment is accessible only when:

- it belongs to the learner's active class;
- its `learnerId` is either null (class-wide) or equals the current learner;
- its status is `assigned`;
- its test status is `published`; and
- for listing, opening, and starting a new attempt, its due date is absent or has not passed.

Accessibility filters are applied before precedence. When both an accessible class-wide and accessible learner-specific assignment exist for the same test, the learner-specific assignment wins; an expired or revoked targeted assignment does not hide a still-accessible class-wide assignment. The existing `/app/tests/[id]` URL may continue using the test ID; the policy resolves the exact assignment before any questions or attempt metadata are returned.

The due date gates entry and attempt start, not completion of an attempt that began on time. Submission uses the attempt's stored `assignmentId` and never re-resolves by test ID. It requires that bound assignment to remain assigned and its test to remain published, but it enforces the attempt's own `expiresAt` rather than reapplying the assignment due date.

Student home and lesson-detail queries will apply the same recipient and availability conditions so inaccessible tests are not advertised.

### 5. Attempts belong to assignments and preserve answers

`TestAttempt` will gain:

- `assignmentId` relation to `TestAssignment`;
- `attemptNumber Int @default(1)`, starting at 1 within an assignment and learner;
- `answers String @default("[]")`, a validated JSON snapshot of `{ questionId, answer }[]`;
- `manualCount Int @default(0)`;
- lifecycle `status`: `in_progress`, `completed`, or `expired`;
- `gradingStatus String @default("not_graded")`: `not_graded`, `graded`, or `pending_manual`;
- nullable `expiresAt` for timed attempts.

The existing `testId`, score, maximum score, per-skill result, lifecycle timestamps, and status fields remain for compatibility with current progress queries. New attempts always populate `assignmentId`; it is nullable only to permit existing local rows to survive the schema transition. A uniqueness constraint on `(assignmentId, userId, attemptNumber)` protects numbering for all new attempts. SQLite and PostgreSQL both treat null components as distinct in this composite constraint, so legacy null-assignment rows do not collide; the migration test will assert this intentionally.

`TestAssignment` will expose its related attempts. The attempt relation uses restrictive delete behavior: an assignment with attempt history cannot be hard-deleted and must instead be revoked through status, preserving the attempt's authorization and audit context. No answer keys or rubrics are included in learner DTOs.

### 6. Starting and submitting an attempt are separate operations

The client test runner will start or resume an attempt through `startTestAttemptAction(testId)` before accepting answers.

The start operation:

1. resolves the accessible assignment;
2. returns the learner's unexpired in-progress attempt when one exists;
3. marks a stale in-progress attempt expired;
4. counts attempts for this assignment and learner;
5. rejects when the assignment limit is exhausted; and
6. creates the next numbered attempt with a server-derived expiry.

Concurrent starts compute the same next attempt number. The database uniqueness constraint allows one insert; a Prisma `P2002` conflict causes the losing request to re-read and return the winning in-progress attempt. This makes browser retries idempotent without trusting client-generated counters.

`submitTestAction` will accept an attempt ID plus answers. It loads the attempt's stored assignment, verifies ownership, requires that assignment to remain assigned and its test published, and never re-resolves another assignment by test ID. The assignment due date is not rechecked for an already-started attempt.

Within a transaction, completion uses a portable compare-and-set update: `updateMany` matches the attempt ID, owner, and `status: "in_progress"` while writing the answer snapshot and objective result. Only the request whose update count is one creates progress snapshots in that transaction. A zero count re-reads the attempt and returns its persisted completed/expired result, so concurrent or retried submissions cannot duplicate progress events on SQLite or PostgreSQL.

If submission arrives after `expiresAt`, the same compare-and-set persists the complete answer snapshot, marks the lifecycle status `expired`, leaves grading as `not_graded`, and returns an expired result without a score or progress snapshot. Re-submitting an already completed or expired attempt returns its persisted result without new side effects.

Until manual grading is implemented, `score` and `maxScore` represent the immediate objective-only result. Manual question points are not included in that denominator, preventing an ungraded response from appearing incorrect.

Attempt limits count started attempts, including expired attempts, because opening a timed assessment consumes an attempt. Limits are intentionally per assignment: deleting and recreating an assignment resets its attempt pool, while a targeted assignment selected over a class-wide assignment has its own pool.

### 7. The timer is server-authoritative

`expiresAt` is calculated from the same server timestamp persisted as `startedAt` plus the test's `timeLimitMin`. The runner displays a countdown derived from `expiresAt`, but the submit action independently enforces the deadline. Client clock changes or disabling JavaScript cannot extend an attempt.

Untimed tests use a null expiry. The UI will distinguish initialization, no-attempts-left, expired, submitting, and completed states.

### 8. Manual responses remain reviewable

Every submitted answer is stored before the attempt completes. Objective questions contribute to the immediate score. Reading, writing, and listening responses that require review set `gradingStatus` to `pending_manual` and remain in the answer snapshot.

The existing result screen may continue explaining that open responses await review, but that message is shown only when persisted manual responses actually exist. Building the teacher grading queue is outside this remediation.

### 9. Privacy and AI authorization are enforced

The teacher roster may still display enrolled learner identity, but CEFR overrides and progress data are omitted when `teacherVisibility` is false. The UI will represent that state as hidden rather than falling back to a misleading default level.

Teacher lesson-preparation AI will require `requireTeachingContext()`. A merely authenticated learner cannot invoke that cost-bearing operation.

### 10. Quality gates become deterministic

- Replace the interactive `next lint` script with an ESLint CLI configuration compatible with the installed Next.js version.
- Change the failing Playwright test to interact with the visible option label, then assert the radio state and completed result.
- Add focused unit/integration tests for registration role rejection, production session-secret validation, missing teaching context, learner-targeted assignments, expired assignments, attempt limits, duplicate starts/submits, answer persistence, timer expiry, privacy filtering, and teacher-only AI access.
- Keep learner answer-key secrecy covered by tests.

Dependency remediation follows an evidence-based decision tree:

1. Query available compatible Next.js 15 patch releases and their resolved `sharp` and `postcss` versions.
2. Prefer a compatible Next.js 15 patch that removes the advisories.
3. If no compatible patch exists, test narrowly scoped pnpm overrides for `sharp >= 0.35.0` and `postcss >= 8.5.23` against build, unit, and end-to-end suites.
4. Do not cross to a new Next.js major merely to silence the audit. If neither compatible option verifies, record the remaining advisory and isolate that upgrade as a separate migration.

## Component boundaries

### Authentication infrastructure

- Session-secret validation remains runtime-neutral for middleware compatibility.
- `getSessionUser()` resolves identity and capabilities.
- `requireTeachingContext()` resolves a concrete privileged tenant context.

### Assessment service

The assessment policy and lifecycle logic will live in a focused server-only module rather than inside React pages. Its public operations are:

- resolve accessible assignment;
- list accessible assignments;
- start or resume attempt;
- submit attempt and return persisted result.

Pages render service results; server actions validate transport input and call one service operation.

### Persistence

Prisma owns assignment/attempt constraints and transaction boundaries. JSON answer data is parsed and validated through Zod before use. Database JSON strings are never trusted through TypeScript casts alone.

## Error handling

Expected authorization and lifecycle failures return typed results suitable for inline UI messages: unauthenticated, forbidden, assignment unavailable, attempts exhausted, attempt expired, invalid answers, and already completed.

Unexpected database and configuration failures remain server errors and must not be converted into authorization success or empty global filters.

## Testing strategy

Implementation follows red-green-refactor for each boundary:

1. Authentication tests prove public input cannot elevate a registration to teacher/admin and production secrets fail closed.
2. Context tests prove missing membership never widens a query and role priority is explicit.
3. Assignment tests cover class-wide, learner-specific, wrong learner, expired, unpublished, and wrong-class cases.
4. Attempt tests cover start, resume, numbering, limit exhaustion, expiry, objective grading, manual-answer persistence, duplicate submission, and progress idempotency. The `P2002` recovery branch is exercised directly with an injected/simulated Prisma unique-conflict result because SQLite writer serialization can make a parallel-call test vacuous.
5. UI/E2E tests prove the visible option interaction, countdown state, successful submission, and permission redirects.
6. Full verification runs database generation/push against a disposable SQLite database, unit tests, lint, build, E2E, and production dependency audit.

## Migration and compatibility

The schema change is additive for existing local data. Every new required scalar column has a default, while `assignmentId` and `expiresAt` are nullable. Legacy attempts may therefore retain a null assignment relation and remain visible in historical progress without a destructive SQLite reset. New attempt services never create null assignment relations. A future production migration can backfill or archive legacy rows before making `assignmentId` required.

The seeded teacher, learner, and administrator accounts remain available. The registration E2E flow will expect a learner account only. Seeded tests and assignments continue using the same IDs and URLs.

## Acceptance criteria

- A public request cannot create a teacher or administrator account.
- Production cannot sign or verify sessions without a strong configured secret.
- No teacher request without a concrete membership can read learner data.
- A learner cannot list, open, start, or submit another learner's targeted assignment.
- Expired assignments cannot start new attempts; attempts started before the assignment due date may finish until their own expiry.
- An expired attempt cannot be scored, but a late submitted answer snapshot is still persisted with `status: "expired"`.
- Attempt limits remain correct per assignment across retries and concurrent starts; recreating an assignment intentionally starts a new attempt pool.
- Every received submission persists its complete response snapshot, and on-time open responses enter `pending_manual` state.
- Timed attempts use and enforce a server-derived expiry.
- Learner progress hidden by privacy settings is not returned to teacher views.
- Learners cannot call teacher preparation AI.
- `User.role` alone grants no learner, teacher, or administrator access; membershipless users receive a stable no-access state.
- Lint is non-interactive, the production build succeeds, unit tests pass, and all E2E tests pass.
- The production dependency audit is clean, or any advisory requiring a framework-major migration is explicitly documented with the failed compatible alternatives.
