# Assessment Integrity Remediation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bind attempts to accessible assignments, persist every submitted answer, and enforce attempt limits and timers on the server without duplicate progress effects.

**Architecture:** Put recipient/availability policy and attempt lifecycle in a server-only assessment service. Pages and server actions consume that service; Prisma constraints protect attempt numbering, while compare-and-set updates protect submission idempotency on SQLite and PostgreSQL. The client starts/resumes an attempt before accepting answers and renders a countdown from server-owned expiry.

**Tech Stack:** Next.js 15, React 19, TypeScript, Zod, Prisma 6 with SQLite, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-08-14-security-assessment-remediation-design.md`

**Prerequisites:** Complete `2026-08-14-auth-tenant-remediation.md` first. This plan consumes membership-scoped learner access and the Vitest `@` alias.

## Global Constraints

- Learner DTOs never contain answer keys or rubrics.
- Due dates gate listing/opening/start; an attempt started on time may submit until its own expiry.
- Submission uses the attempt's stored `assignmentId`, never a new test-ID lookup.
- Late submissions persist answers, mark the attempt expired, and create no score/progress.
- Attempt limits are per assignment; recreating an assignment intentionally creates a new pool.
- Hard deletion of an assignment with attempt history is restricted.
- Do not commit, push, or open a pull request unless the user explicitly asks.

---

### Task 1: Add assignment-owned attempt persistence

**Files:**
- Modify: `packages/db/prisma/schema.prisma`
- Create: `packages/db/src/attempt-schema.test.ts`

**Interfaces:**
- Adds: `TestAssignment.attempts TestAttempt[]`
- Adds: nullable `TestAttempt.assignmentId`, `attemptNumber`, `answers`, `manualCount`, `gradingStatus`, `expiresAt`
- Adds: `@@unique([assignmentId, userId, attemptNumber])`

- [ ] **Step 1: Add a schema-contract test**

Read the schema text and assert the exact defaults, relation, restrictive delete behavior, and unique constraint. This test protects the additive migration contract before database integration tests exist.

```ts
expect(schema).toContain('attemptNumber Int @default(1)');
expect(schema).toContain('answers String @default("[]")');
expect(schema).toContain('assignment TestAssignment? @relation');
expect(schema).toContain('@@unique([assignmentId, userId, attemptNumber])');
```

- [ ] **Step 2: Run the DB test and observe failure**

Run: `pnpm --filter @lingualoop/db test -- src/attempt-schema.test.ts`

Expected: FAIL because the fields are absent.

- [ ] **Step 3: Extend the Prisma schema**

Use `onDelete: Restrict` on the optional assignment relation. Extend lifecycle status documentation to include `expired`. Keep `assignmentId` and `expiresAt` nullable; give all other added scalar fields the approved defaults.

- [ ] **Step 4: Generate Prisma client and push to a disposable SQLite database**

Run with a task-specific `DATABASE_URL=file:./lingualoop-remediation-test.db`:

```text
pnpm --filter @lingualoop/db generate
pnpm --filter @lingualoop/db db:push
```

Expected: both commands exit 0 without a destructive reset prompt.

- [ ] **Step 5: Run the schema test**

Run: `pnpm --filter @lingualoop/db test -- src/attempt-schema.test.ts`

Expected: PASS.

- [ ] **Step 6: Apply the additive schema to the active development/E2E database**

Load `DATABASE_URL` from `apps/web/.env.local` into the current process without printing it, then run:

```text
pnpm --filter @lingualoop/db generate
pnpm --filter @lingualoop/db db:push
```

Expected: an additive push exits 0 with no reset prompt. Abort and investigate rather than accepting if Prisma requests destructive reset. This step must finish before any browser test uses the new attempt fields.

---

### Task 2: Centralize learner assignment availability

**Files:**
- Create: `apps/web/src/features/student/assessment-policy.ts`
- Create: `apps/web/src/features/student/assessment-policy.test.ts`
- Modify: `apps/web/src/features/student/home.tsx`
- Modify: `apps/web/src/app/app/lessons/[id]/page.tsx`
- Modify: `apps/web/src/app/app/tests/[id]/page.tsx`

**Interfaces:**
- Produces: `learnerAssignmentWhere(input): Prisma.TestAssignmentWhereInput`
- Produces: `findAccessibleAssignment(db, input): Promise<AccessibleAssignment | null>`

- [ ] **Step 1: Write failing policy tests**

Assert that the generated Prisma condition contains class scope, `learnerId` null/current-user OR, assigned status, published test, and null/future due-date OR. Add a pure precedence test that filters unavailable assignments first and then prefers a learner-specific survivor.

```ts
expect(preferAccessibleAssignment([
  classWideFuture,
  targetedExpired,
])).toEqual(classWideFuture);
```

- [ ] **Step 2: Run the focused policy test and observe failure**

Run: `pnpm --filter @lingualoop/web test -- src/features/student/assessment-policy.test.ts`

Expected: FAIL because the policy module does not exist.

- [ ] **Step 3: Implement the policy**

Accept `{ userId, classGroupId, now, testId?, lessonId? }`. Build one Prisma `AND` condition and query all survivors with test/questions as requested. Prefer `learnerId === userId`; otherwise return the deterministic first row by assignment ID.

- [ ] **Step 4: Replace all three independent assignment queries**

Use `learnerAssignmentWhere()` for home and lesson listing. Use `findAccessibleAssignment()` for the test page. Do not expose inaccessible test titles or question DTOs.

- [ ] **Step 5: Run policy and production-build type checking**

Run: `pnpm --filter @lingualoop/web test -- src/features/student/assessment-policy.test.ts`

Expected: PASS.

---

### Task 3: Start or resume attempts idempotently

**Files:**
- Create: `apps/web/src/features/student/attempt-service.ts`
- Create: `apps/web/src/features/student/attempt-service.test.ts`
- Modify: `apps/web/src/features/student/actions.ts`

**Interfaces:**
- Produces: `startOrResumeAttempt(db, input): Promise<StartAttemptResult>`
- Produces server action: `startTestAttemptAction(testId: string): Promise<StartAttemptResult>`

```ts
type StartAttemptResult =
  | {
      ok: true;
      attemptId: string;
      attemptNumber: number;
      expiresAt: string | null;
      attemptsRemaining: number;
    }
  | { ok: false; code: "unavailable" | "attempts_exhausted"; error: string };
```

- [ ] **Step 1: Write failing service tests**

Using a mockable Prisma-shaped dependency, cover: accessible start, unexpired resume, stale-attempt expiration, exhausted limit, timer-derived expiry, and simulated `P2002` recovery returning the winning attempt.

```ts
expect(await startOrResumeAttempt(db, {
  userId: "u1",
  classGroupId: "c1",
  testId: "t1",
  now,
})).toMatchObject({ ok: true, attemptNumber: 1 });
```

- [ ] **Step 2: Run the service test and observe failure**

Run: `pnpm --filter @lingualoop/web test -- src/features/student/attempt-service.test.ts`

Expected: FAIL because the service does not exist.

- [ ] **Step 3: Implement start/resume**

Resolve assignment availability first. In a transaction, return a live in-progress attempt, expire stale attempts, count all attempts for `(assignmentId, userId)`, and create number `count + 1` with one shared `startedAt`/expiry timestamp. Catch `Prisma.PrismaClientKnownRequestError` code `P2002` outside the transaction and re-read the winning in-progress attempt.

- [ ] **Step 4: Add and validate the server action**

Require a learner-scoped user, validate `testId` with Zod, invoke the service with global Prisma, and map expected service errors to stable user messages.

- [ ] **Step 5: Run start-attempt tests**

Run: `pnpm --filter @lingualoop/web test -- src/features/student/attempt-service.test.ts`

Expected: PASS, including direct P2002 recovery coverage.

---

### Task 4: Submit attempts with compare-and-set idempotency

**Files:**
- Modify: `apps/web/src/features/student/attempt-service.ts`
- Modify: `apps/web/src/features/student/attempt-service.test.ts`
- Modify: `apps/web/src/features/student/actions.ts`

**Interfaces:**
- Produces: `submitAttempt(db, input): Promise<SubmitAttemptResult>`
- Changes server action to `submitTestAction(formData: FormData): Promise<SubmitTestResult>` with `attemptId` and JSON `answers` fields

```ts
type SubmitTestResult =
  | {
      ok: true;
      status: "completed";
      score: number;
      maxScore: number;
      manualCount: number;
      perSkill: Record<string, { correct: number; total: number }>;
    }
  | { ok: true; status: "expired"; manualCount: number }
  | { ok: false; code: "unavailable" | "invalid"; error: string };
```

- [ ] **Step 1: Add failing submission tests**

Cover objective scoring, manual answer persistence, late answer persistence with expired/no-score result, bound-assignment use, completed retry, simulated concurrent zero-count retry, and exactly-once progress creation. Add a due-date boundary case where `assignment.dueDate < now` but the bound attempt has `expiresAt > now`; submission must succeed because the due date gates start only. Add a recreated-assignment case proving its first attempt uses a fresh per-assignment pool despite historical attempts for the same test.

```ts
expect(db.testAttempt.updateMany).toHaveBeenCalledWith(expect.objectContaining({
  where: { id: "a1", userId: "u1", status: "in_progress" },
  data: expect.objectContaining({ answers: JSON.stringify(answers) }),
}));
```

- [ ] **Step 2: Run tests and observe the missing submit service**

Run: `pnpm --filter @lingualoop/web test -- src/features/student/attempt-service.test.ts`

Expected: FAIL on submission cases.

- [ ] **Step 3: Implement objective grading as a pure helper**

Validate stored question option JSON and submitted answers through Zod. Score only `mcq` and `gapFill`; count other question types as manual. `maxScore` includes objective points only.

- [ ] **Step 4: Implement transactional compare-and-set submission**

Load by attempt ID and owner, including the stored assignment and published test/questions. Do not call the test-ID assignment resolver. In an interactive transaction:

1. calculate the persisted result;
2. call `updateMany` with `status: "in_progress"`;
3. when count is one, create progress snapshots and return the result;
4. when count is zero, re-read and return the persisted completed/expired result.

For late submissions, store answers and set `status: "expired"`, `gradingStatus: "not_graded"`, with no progress writes. For on-time open responses, set `status: "completed"`, `gradingStatus: "pending_manual"`.

- [ ] **Step 5: Change the server action transport contract**

Zod-parse `{ attemptId, answers }`, require a learner context, and delegate all lifecycle decisions to `submitAttempt()`.

- [ ] **Step 6: Run attempt service and existing unit tests**

Run: `pnpm --filter @lingualoop/web test -- src/features/student/attempt-service.test.ts src/lib/session-token.test.ts`

Expected: PASS.

---

### Task 5: Initialize the runner and enforce the visible timer

**Files:**
- Modify: `apps/web/src/features/student/test-runner.tsx`
- Modify: `apps/web/src/app/app/tests/[id]/page.tsx`
- Create: `apps/web/src/features/student/test-runner.test.tsx`
- Modify: `apps/web/vitest.config.ts`
- Modify: `apps/web/package.json`

**Interfaces:**
- Consumes: `startTestAttemptAction(testId)` and `submitTestAction(formData)` containing `attemptId` and `answers`
- Produces: initialization/error/countdown/expired/completed runner states

- [ ] **Step 1: Add React Testing Library dependencies/config only if absent**

Install `@testing-library/react`, `@testing-library/jest-dom`, and `jsdom` as web dev dependencies. Configure the runner test for `environment: "jsdom"`, load jest-dom assertions, and verify the Vite alias mapping `@` to `apps/web/src` added by the auth plan remains present.

- [ ] **Step 2: Write failing component tests**

Mock server actions and fake timers. Assert that questions are disabled until start succeeds, countdown derives from returned `expiresAt`, attempt ID is submitted, and reaching zero triggers one submission whose answers are preserved.

- [ ] **Step 3: Run the component test and observe failure**

Run: `pnpm --filter @lingualoop/web test -- src/features/student/test-runner.test.tsx`

Expected: FAIL because the runner does not initialize attempts.

- [ ] **Step 4: Implement runner initialization and countdown**

Start in an initialization state. Call the start action once per test ID, store `attemptId`/`expiresAt`, and use a one-second interval for display only. Keep a ref to the latest answers so the one-shot expiry submission persists current input. The server remains authoritative if the browser timer is delayed.

- [ ] **Step 5: Update the page contract**

The server page resolves assignment/questions but does not create an attempt during GET. Pass `test.id`, questions, and display metadata to the runner; attempts remaining comes from the start result rather than an untrusted client counter.

- [ ] **Step 6: Run component and service tests**

Run: `pnpm --filter @lingualoop/web test -- src/features/student/test-runner.test.tsx src/features/student/attempt-service.test.ts`

Expected: PASS.

---

### Task 6: Prove recipient, persistence, and timing behavior end-to-end

**Files:**
- Modify: `apps/web/e2e/student.spec.ts`
- Create: `apps/web/e2e/assessment-access.spec.ts`

**Interfaces:**
- Consumes: seeded users plus test fixtures created and cleaned by each E2E case
- Produces: browser/database evidence for the assessment acceptance criteria

- [ ] **Step 1: Repair the visible MCQ interaction**

Click the visible option text/label, then assert the hidden radio is checked. Do not call `check()` directly on an `sr-only` input.

- [ ] **Step 2: Add targeted-assignment E2E coverage**

Create a second learner in the seeded class and a learner-targeted assignment using per-run identifiers derived from `testInfo.workerIndex`, `testInfo.repeatEachIndex`, and a timestamp. Assert the target can list/open it and the classmate receives not-found/denied. Clean up only fixture IDs created by the test.

- [ ] **Step 3: Add persistence and timer coverage**

Submit a test containing one objective and one open response; query Prisma to assert `assignmentId`, answer snapshot, `manualCount`, and `pending_manual`. For expiry coverage, start the attempt normally, backdate that generated attempt's `expiresAt` directly through Prisma, then submit and assert the snapshot is stored with `expired` and no progress row; do not wait for the one-minute minimum timer.

- [ ] **Step 4: Run assessment E2E files**

Run: `pnpm --filter @lingualoop/web exec playwright test e2e/student.spec.ts e2e/assessment-access.spec.ts`

Expected: all assessment cases PASS.

- [ ] **Step 5: Run the complete deterministic gate for this plan**

Run:

```text
pnpm test
pnpm build
pnpm --filter @lingualoop/web e2e
```

Expected: all commands exit 0.
