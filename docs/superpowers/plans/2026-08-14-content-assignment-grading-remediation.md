# Content, Assignment, and Grading Remediation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver complete lesson/test authoring, immutable published versions, resumable drafts, targeted assignments, learner delivery tracking, attempt history, and teacher manual grading.

**Architecture:** Separate stable content roots from editable/published versions. Assignments reference sealed versions and fan out into recipient delivery records, so later edits cannot alter assigned work. Use scoped repositories and policy services for draft ownership, publish validation, assignment targeting, availability, grading, and result visibility.

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript, Prisma/SQLite, Zod, Vitest, React Testing Library, Playwright.

**Spec:** `docs/superpowers/specs/2026-08-14-product-completeness-remediation-design.md`

## Global Constraints

- Consume active workspace and student-scope contracts from the first two remediation plans.
- Existing lessons, tests, assignments, questions, and attempts must be backfilled without losing IDs or learner results.
- Editing a published root clones its latest published version into a new draft; it never mutates a sealed version.
- An assignment references one sealed version and explicit recipient deliveries.
- Learner test reads never expose answer keys or rubrics.
- Every publish, assign, submit, and grade command is idempotent under retry and scoped to organization/class.
- Manual score cannot exceed question points or reduce already-earned objective score.
- Do not commit, push, or open a PR without explicit user authorization.

---

## File map

- `packages/db/prisma/schema.prisma`: stable roots, version records, versioned items/questions/resources, assignments, deliveries, and grade records.
- `packages/types/src/index.ts`: content draft, publish, assignment, delivery, grading, and result contracts.
- `apps/web/src/features/content/decoders.ts`: validated JSON/value decoding at the persistence boundary.
- `apps/web/src/features/teacher/content/version-service.ts`: draft, clone, publish, archive, and ownership policies.
- `apps/web/src/features/teacher/assignments/service.ts`: recipient resolution and delivery lifecycle.
- `apps/web/src/features/teacher/grading/service.ts`: manual grading and result finalization.
- `apps/web/src/features/student/attempt-service.ts`: version-bound start/submit behavior.
- Teacher lesson/test detail and edit routes under `apps/web/src/app/teach`.
- Assignment and grading routes under `apps/web/src/app/teach/assignments` and `apps/web/src/app/teach/grading`.
- Learner result history route under `apps/web/src/app/app/tests/history`.

### Task 1: Add versioned-content and delivery persistence

**Files:**
- Modify: `packages/db/prisma/schema.prisma`
- Create: `packages/db/src/content-version-schema.test.ts`
- Modify: `packages/types/src/index.ts`

**Interfaces:**
- Produces `LessonVersion`, `TestVersion`, version-bound item/resource/question records, `LessonDelivery`, `TestDelivery`, and `ManualGrade`.
- Produces `ContentStatus`, `AssignmentTarget`, `AssignmentWindow`, and `GradeInput`.

- [ ] **Step 1: Write failing DMMF tests for immutable references**

```ts
it("binds assignments and attempts to immutable versions", () => {
  const lessonAssignment = model("LessonAssignment");
  const testAssignment = model("TestAssignment");
  const attempt = model("TestAttempt");
  expect(fieldNames(lessonAssignment)).toContain("lessonVersionId");
  expect(fieldNames(testAssignment)).toContain("testVersionId");
  expect(fieldNames(attempt)).toContain("testVersionId");
  expect(model("LessonVersion")).toBeDefined();
  expect(model("TestVersion")).toBeDefined();
});
```

- [ ] **Step 2: Run the schema test and confirm failure**

Run: `pnpm --filter @lingualoop/db test -- content-version-schema.test.ts`
Expected: FAIL because version and delivery models do not exist.

- [ ] **Step 3: Add stable roots and version models additively**

```prisma
model LessonVersion {
  id            String   @id @default(cuid())
  lessonId      String
  versionNumber Int
  status        String   @default("draft")
  title         String
  description   String   @default("")
  objective     String   @default("")
  cefrLevel     String   @default("B1")
  skills        String   @default("[]")
  createdById   String
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt
  publishedAt   DateTime?

  lesson      Lesson                  @relation(fields: [lessonId], references: [id], onDelete: Cascade)
  items       LessonVersionItem[]
  resources   LessonVersionResource[]
  assignments LessonAssignment[]

  @@unique([lessonId, versionNumber])
  @@index([lessonId, status])
}

model TestVersion {
  id            String   @id @default(cuid())
  testId        String
  versionNumber Int
  status        String   @default("draft")
  title         String
  instructions  String   @default("")
  cefrLevel     String   @default("B1")
  timeLimitMin  Int?
  shuffle       Boolean  @default(false)
  createdById   String
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt
  publishedAt   DateTime?

  test        Test             @relation(fields: [testId], references: [id], onDelete: Cascade)
  questions   VersionQuestion[]
  assignments TestAssignment[]
  attempts    TestAttempt[]

  @@unique([testId, versionNumber])
  @@index([testId, status])
}
```

Add version item/resource/question tables with restrictive version relations. Add nullable version foreign keys first so live rows can be backfilled before legacy fields are removed.

- [ ] **Step 4: Add recipient delivery and grade records**

```prisma
model TestDelivery {
  id           String   @id @default(cuid())
  assignmentId String
  learnerId    String
  status       String   @default("assigned")
  openedAt     DateTime?
  completedAt  DateTime?

  assignment TestAssignment @relation(fields: [assignmentId], references: [id], onDelete: Cascade)
  learner    User           @relation(fields: [learnerId], references: [id], onDelete: Cascade)

  @@unique([assignmentId, learnerId])
  @@index([learnerId, status])
}

model ManualGrade {
  id         String   @id @default(cuid())
  attemptId  String
  questionId String
  graderId   String
  points     Int
  feedback   String   @default("")
  gradedAt   DateTime @default(now())

  attempt TestAttempt @relation(fields: [attemptId], references: [id], onDelete: Cascade)
  @@unique([attemptId, questionId])
}
```

Add the corresponding `LessonDelivery` model and indexes.

- [ ] **Step 5: Define shared contracts**

```ts
export type ContentStatus = "draft" | "published" | "archived";
export type AssignmentTarget =
  | { kind: "class"; classGroupId: string }
  | { kind: "learners"; classGroupId: string; learnerIds: string[] };

export interface AssignmentWindow {
  availableAt: string | null;
  dueAt: string | null;
}

export interface GradeInput {
  attemptId: string;
  grades: Array<{ questionId: string; points: number; feedback: string }>;
}
```

- [ ] **Step 6: Generate the additive client and run schema tests**

Run: `pnpm --filter @lingualoop/db db:generate`
Run: `pnpm --filter @lingualoop/db test -- content-version-schema.test.ts`
Expected: PASS before data backfill.

- [ ] **Step 7: Checkpoint without committing**

Record model/relation evidence.

### Task 2: Backfill current content into version 1 without data loss

**Files:**
- Create: `packages/db/prisma/backfill-content-versions.ts`
- Create: `packages/db/src/content-version-backfill.test.ts`
- Modify: `packages/db/package.json`
- Modify: `packages/db/prisma/seed.ts`

**Interfaces:**
- Produces: idempotent `backfillContentVersions(prisma)`.
- Consumes legacy Lesson/Test/Item/Question/Assignment rows.

- [ ] **Step 1: Write a failing idempotent backfill test**

```ts
it("creates one published version per existing published root and preserves assignment bindings", async () => {
  await backfillContentVersions(prisma);
  await backfillContentVersions(prisma);
  expect(await prisma.lessonVersion.count({ where: { lessonId } })).toBe(1);
  expect(await prisma.lessonAssignment.findUniqueOrThrow({ where: { id: assignmentId } }))
    .toMatchObject({ lessonVersionId: expect.any(String) });
});
```

- [ ] **Step 2: Run the backfill test and verify failure**

Run: `pnpm --filter @lingualoop/db test -- content-version-backfill.test.ts`
Expected: FAIL because the backfill function is missing.

- [ ] **Step 3: Implement a transactionally idempotent backfill**

For each root, upsert version 1 using `[rootId, versionNumber]`, copy ordered items/resources/questions, bind existing assignments and attempts, and create recipient deliveries from the assignment target plus current active learner memberships. Support `--dry-run`, `--snapshot <path>`, and `--apply`; dry-run reports counts without writes, snapshot exports the affected legacy rows with a checksum, and apply uses one transaction. Never delete legacy rows in this step.

- [ ] **Step 4: Dry-run, snapshot, then run backfill twice against a fresh fixture and the active development database**

Run: `pnpm --filter @lingualoop/db db:push`
Run: `pnpm --filter @lingualoop/db db:backfill-content-versions -- --dry-run`
Run: `pnpm --filter @lingualoop/db db:backfill-content-versions -- --snapshot packages/db/backups/content-version-preflight.json --apply`
Run: `pnpm --filter @lingualoop/db db:backfill-content-versions -- --apply`
Expected: dry-run reports the same source counts stored in the checksummed snapshot, and the second apply creates no duplicate version, item, question, assignment, or delivery.

- [ ] **Step 5: Update seed to create roots and versions through the new shape**

Seed one published and one draft version where useful for E2E. Keep deterministic IDs/unique selectors so repeated seed runs are safe.

- [ ] **Step 6: Run DB suites**

Run: `pnpm --filter @lingualoop/db test`
Expected: all schema/backfill tests pass.

- [ ] **Step 7: Checkpoint without committing**

Record row counts before/after and idempotency evidence.

### Task 3: Add validated content decoders and version policies

**Files:**
- Create: `apps/web/src/features/content/decoders.ts`
- Create: `apps/web/src/features/content/decoders.test.ts`
- Create: `apps/web/src/features/teacher/content/version-service.ts`
- Create: `apps/web/src/features/teacher/content/version-service.test.ts`

**Interfaces:**
- Produces: `decodeSkills`, `decodeItemFields`, `decodeQuestionOptions`, `createDraft`, `clonePublishedToDraft`, `publishDraft`, `archiveRoot`.

- [ ] **Step 1: Write failing decoder and state-transition tests**

```ts
it("returns a safe empty skill list for malformed stored JSON", () => {
  expect(decodeSkills("not-json")).toEqual({ ok: false, value: [] });
});

it("clones a sealed version instead of mutating it", async () => {
  const result = await clonePublishedToDraft(db, { actor: teacherScope, rootId: "lesson1", kind: "lesson" });
  expect(result).toMatchObject({ ok: true, draft: { versionNumber: 2, status: "draft" } });
  expect(db.lessonVersion.update).not.toHaveBeenCalledWith(expect.objectContaining({ where: { id: "published-v1" } }));
});
```

- [ ] **Step 2: Run tests and confirm failure**

Run: `pnpm --filter @lingualoop/web test -- src/features/content src/features/teacher/content`
Expected: FAIL because decoders and policies are absent.

- [ ] **Step 3: Implement explicit Zod decoders**

Return `{ ok, value }` rather than throwing during render. Log only entity IDs and error codes; never log learner answers or secret answer keys.

- [ ] **Step 4: Implement scoped version state transitions**

Allow one draft per root. Publish requires ownership, at least one valid item/question, valid URLs/media references, and no concurrent newer version. Use `updateMany` compare-and-set from `draft` to `published` and return `version_conflict` when zero rows update.

- [ ] **Step 5: Run focused tests**

Run: `pnpm --filter @lingualoop/web test -- src/features/content src/features/teacher/content`
Expected: malformed persistence, ownership, clone, publish, conflict, and archive cases pass.

- [ ] **Step 6: Checkpoint without committing**

Record transition table and decoder evidence.

### Task 4: Deliver lesson detail, edit, autosave, and publish

**Files:**
- Modify: `apps/web/src/features/teacher/lesson-builder.tsx`
- Split/create: `apps/web/src/features/teacher/lessons/editor.tsx`
- Create: `apps/web/src/features/teacher/lessons/actions.ts`
- Create: `apps/web/src/features/teacher/lessons/editor.test.tsx`
- Create: `apps/web/src/app/teach/lessons/[lessonId]/page.tsx`
- Create: `apps/web/src/app/teach/lessons/[lessonId]/edit/page.tsx`
- Modify: `apps/web/src/app/teach/lessons/page.tsx`
- Modify: `apps/web/src/app/teach/page.tsx`

**Interfaces:**
- Consumes version policy service.
- Produces `saveLessonDraftAction`, `publishLessonVersionAction`, `duplicateLessonAction`, `archiveLessonAction`.

- [ ] **Step 1: Write failing editor tests**

Cover initial draft load, edit/reorder/remove/add item, resource URL validation, draft save retry, rejected promise cleanup, publish conflict, duplicate, archive confirmation, and keyboard ordering.

```tsx
it("keeps the form editable after a rejected draft save", async () => {
  saveLessonDraftAction.mockRejectedValueOnce(new Error("network"));
  render(<LessonEditor initial={draft} />);
  await user.click(screen.getByRole("button", { name: "Save draft" }));
  expect(await screen.findByText(/could not save/i)).toBeVisible();
  expect(screen.getByRole("button", { name: "Save draft" })).toBeEnabled();
});
```

- [ ] **Step 2: Run the component test and confirm failure**

Run: `pnpm --filter @lingualoop/web test -- src/features/teacher/lessons/editor.test.tsx`
Expected: FAIL because the editor is missing.

- [ ] **Step 3: Split the builder into a reusable controlled editor**

Use stable item IDs rather than array indexes. Add Edit, Duplicate item, Move up/down, Remove, editable resource title/URL, and no-op-free audio preview behavior. Save dirty state after 800ms idle and retain an explicit Save draft button.

- [ ] **Step 4: Implement actions through the version service**

Actions validate discriminated lesson-draft input, active organization/class, and root ownership. Publish optionally opens assignment creation but never silently assigns during draft save.

- [ ] **Step 5: Make teacher lesson cards and dashboard entries actionable**

Cards link to detail. Detail shows status/version/last update plus Edit, Duplicate, Archive, and Assign. Published roots show “Edit as new version.”

- [ ] **Step 6: Run lesson unit/component tests**

Run: `pnpm --filter @lingualoop/web test -- src/features/teacher/lessons src/features/teacher/content`
Expected: all editor and version cases pass.

- [ ] **Step 7: Checkpoint without committing**

Capture draft recovery and version-clone evidence.

### Task 5: Deliver test detail, edit, question tools, and publish

**Files:**
- Modify/split: `apps/web/src/features/teacher/test-builder.tsx`
- Create: `apps/web/src/features/teacher/tests/editor.tsx`
- Create: `apps/web/src/features/teacher/tests/actions.ts`
- Create: `apps/web/src/features/teacher/tests/editor.test.tsx`
- Create: `apps/web/src/app/teach/tests/[testId]/page.tsx`
- Create: `apps/web/src/app/teach/tests/[testId]/edit/page.tsx`
- Modify: `apps/web/src/app/teach/tests/page.tsx`

**Interfaces:**
- Produces: `saveTestDraftAction`, `publishTestVersionAction`, `duplicateTestAction`, `archiveTestAction`.
- Consumes: version policies and typed question schemas.

- [ ] **Step 1: Write failing test-editor cases**

Cover load/save, five question types, duplicate/reorder/delete, shuffle, timer, attempt policy defaults, passage/media requirements, manual rubric, conflict, retry, archive, and answer-key secrecy in serialized page props.

- [ ] **Step 2: Run the editor suite and verify failure**

Run: `pnpm --filter @lingualoop/web test -- src/features/teacher/tests/editor.test.tsx`
Expected: FAIL because the reusable version editor is absent.

- [ ] **Step 3: Implement type-specific question editors**

Each question type owns its required fields. Listening requires transcript plus an optional owned media asset reference. Writing uses a multiline rubric. Switching type clears incompatible answer fields only after confirmation.

- [ ] **Step 4: Implement versioned actions and routes**

Follow lesson semantics: one mutable draft, sealed publishes, edit-as-clone, actionable cards, detail status, duplicate, archive, and assign.

- [ ] **Step 5: Run test editor and version suites**

Run: `pnpm --filter @lingualoop/web test -- src/features/teacher/tests src/features/teacher/content`
Expected: all question/editor/version cases pass.

- [ ] **Step 6: Checkpoint without committing**

Record answer-key boundary and draft-state evidence.

### Task 6: Add targeted assignments, availability, due dates, and deliveries

**Files:**
- Create: `apps/web/src/features/teacher/assignments/service.ts`
- Create: `apps/web/src/features/teacher/assignments/service.test.ts`
- Create: `apps/web/src/features/teacher/assignments/actions.ts`
- Create: `apps/web/src/features/teacher/assignments/assignment-form.tsx`
- Create: `apps/web/src/features/teacher/assignments/assignment-form.test.tsx`
- Create: `apps/web/src/app/teach/assignments/page.tsx`
- Modify: `apps/web/src/app/app/lessons/page.tsx`
- Modify: `apps/web/src/app/app/lessons/[id]/page.tsx`
- Modify: `apps/web/src/app/app/tests/[id]/page.tsx`
- Modify: `apps/web/src/features/student/attempt-service.ts`

**Interfaces:**
- Produces `createAssignment`, `updateAssignmentWindow`, `cancelAssignment`, `listAssignments`, `findAccessibleLessonDelivery`, `findAccessibleTestDelivery`.

- [ ] **Step 1: Write failing assignment policy tests**

```ts
it("assigns a sealed version only to active learners in the scoped class", async () => {
  const result = await createAssignment(db, {
    actor: teacherScope,
    content: { kind: "lesson", versionId: "lv1" },
    target: { kind: "learners", classGroupId: "c1", learnerIds: ["u2"] },
    window: { availableAt: null, dueAt: due.toISOString() },
  });
  expect(result).toMatchObject({ ok: true, recipientCount: 1 });
});
```

Cover draft-version denial, foreign learner, duplicate assignment, invalid window, future availability, overdue visibility, cancelled assignment, class fan-out, and targeted precedence.

- [ ] **Step 2: Run tests and confirm failure**

Run: `pnpm --filter @lingualoop/web test -- src/features/teacher/assignments`
Expected: FAIL because assignment service is missing.

- [ ] **Step 3: Implement transactionally bound assignments and deliveries**

Validate recipient membership before creating the assignment. Use a uniqueness key over content version, target, and window or an idempotency key supplied by the action. Create recipient deliveries in the same transaction and emit notifications afterward through the typed notification service.

- [ ] **Step 4: Build assignment form and management index**

Expose class/all learners or selected learners, searchable recipient list, available date, due date, attempts allowed for tests, attached lesson, review summary, and confirmation. Index filters by content type/status/due window and links to recipients/results.

- [ ] **Step 5: Replace learner lesson discovery with delivery policy**

Learner Home, lessons index/detail, and tests use accessible deliveries, not bare class content. Detail marks `openedAt`; explicit Complete lesson marks `completedAt`. Another learner’s delivery returns not found.

- [ ] **Step 6: Run assignment and learner access tests**

Run: `pnpm --filter @lingualoop/web test -- src/features/teacher/assignments src/features/student/assessment-policy.test.ts`
Expected: targeted, availability, due date, and completion cases pass.

- [ ] **Step 7: Checkpoint without committing**

Record version-binding and recipient-scope evidence.

### Task 7: Bind attempts to versions and add teacher grading

**Files:**
- Modify: `apps/web/src/features/student/attempt-service.ts`
- Modify: `apps/web/src/features/student/attempt-service.test.ts`
- Create: `apps/web/src/features/teacher/grading/service.ts`
- Create: `apps/web/src/features/teacher/grading/service.test.ts`
- Create: `apps/web/src/features/teacher/grading/actions.ts`
- Create: `apps/web/src/app/teach/grading/page.tsx`
- Create: `apps/web/src/app/teach/grading/[attemptId]/page.tsx`
- Create: `apps/web/src/features/teacher/grading/grading-form.tsx`
- Create: `apps/web/src/app/app/tests/history/[attemptId]/page.tsx`

**Interfaces:**
- Produces: `listGradingQueue`, `getGradeableAttempt`, `gradeAttempt`, `getLearnerAttemptResult`.
- Consumes: version-bound assignment/delivery and `GradeInput`.

- [ ] **Step 1: Extend attempt tests to prove immutable version reads**

Create version 1 assignment, clone/publish version 2, and assert an attempt on the original assignment still renders/scores version 1 questions. Confirm answer keys remain server-only.

- [ ] **Step 2: Write failing manual-grade tests**

```ts
it("finalizes pending manual work exactly once", async () => {
  const result = await gradeAttempt(db, { actor: teacherScope, input: gradeInput, now });
  expect(result).toMatchObject({ ok: true, gradingStatus: "graded", score: 8, maxScore: 10 });
  await expect(gradeAttempt(db, { actor: teacherScope, input: gradeInput, now })).resolves.toMatchObject({
    ok: true,
    gradingStatus: "graded",
    replayed: true,
  });
});
```

Cover foreign class, objective-only attempt, invalid question, excess/negative points, partial manual submission, concurrent grading, expired attempt, feedback length, and learner result ownership.

- [ ] **Step 3: Run immutable-version and manual-grade tests and confirm failure**

Run: `pnpm --filter @lingualoop/web test -- src/features/student/attempt-service.test.ts src/features/teacher/grading`
Expected: FAIL because attempts are not version-bound and grading services are absent.

- [ ] **Step 4: Implement version-bound start and submit**

Store `testVersionId` on attempt creation. Validate answers against that version. Preserve the current compare-and-set submission and exact-once progress behavior.

- [ ] **Step 5: Implement scoped grading and final result notification**

The grading transaction upserts per-question grades, recalculates total/per-skill scores, and changes `pending_manual` to `graded` only when every manual question has a grade. Emit a learner notification linking to attempt history.

- [ ] **Step 6: Build queue, grading form, and learner history**

Queue filters pending/graded and class/learner. Grading view shows prompt, learner answer, points maximum, score control, feedback, and objective-score summary. Learner history hides rubrics/answer keys and labels pending manual results honestly.

- [ ] **Step 7: Run attempt and grading tests**

Run: `pnpm --filter @lingualoop/web test -- src/features/student/attempt-service.test.ts src/features/teacher/grading`
Expected: all immutable, idempotent, scope, and scoring cases pass.

- [ ] **Step 8: Checkpoint without committing**

Record exact-once and cross-version evidence.

### Task 8: Prove author-edit-assign-submit-grade journeys

**Files:**
- Create: `apps/web/e2e/content-lifecycle.spec.ts`
- Create: `apps/web/e2e/grading.spec.ts`
- Modify: `docs/reviews/implementation/requirements-matrix.md`

**Interfaces:**
- Consumes Tasks 1–7.
- Produces release evidence.

- [ ] **Step 1: Write E2E journeys**

Cover lesson draft autosave/reload, publish, edit-as-version, old-assignment immutability, item reorder, test draft/edit, targeted recipients, availability/due date, lesson completion, manual answer submission, teacher grading, learner result notification/history, cross-class denial, and mobile editor recovery.

- [ ] **Step 2: Run the new E2E files and fix only product defects**

Run: `pnpm --filter @lingualoop/web e2e -- e2e/content-lifecycle.spec.ts e2e/grading.spec.ts`
Expected: all journeys pass with exact fixture cleanup.

- [ ] **Step 3: Run additive migration/backfill verification from a fresh database copy**

Create a temporary SQLite database, apply schema, seed, run backfill twice, execute content/assessment tests, and compare lesson/test/assignment/attempt counts before and after.

- [ ] **Step 4: Run the full release gate**

Run: `pnpm test`
Run: `pnpm lint`
Run: `pnpm build`
Run: `pnpm --filter @lingualoop/web e2e`
Run: `pnpm audit --prod`
Expected: all commands pass.

- [ ] **Step 5: Update requirements traceability**

Map mockups 18, 25, 26, and 27 plus content portions of 20/21 to routes, services, models, and tests.

- [ ] **Step 6: Independent review checkpoint**

Request focused review of data migration, immutability, answer-key secrecy, assignment policy, exact-once progress, grading math, tenancy, and accessibility. Resolve all Critical and Important findings.

- [ ] **Step 7: Checkpoint without committing**

Leave the verified working tree uncommitted without explicit permission.
