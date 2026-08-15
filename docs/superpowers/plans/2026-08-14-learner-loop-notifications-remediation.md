# Learner Loop and Notifications Remediation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn captured and assigned language content into a complete learner loop: onboarding, placement, study plan, SRS practice, writing/speaking feedback, actionable notifications, evidence-based progress, and accessible level-up feedback.

**Architecture:** Keep `LearningItem` as canonical content and add scheduling cards plus immutable practice evidence. Deterministic practice, placement, scoring, and feedback always work locally; optional AI enriches results through existing provider-neutral interfaces. Derive study plan/progress from server-owned events and connect notifications to useful destinations.

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript, Prisma/SQLite, Zod, Vitest, React Testing Library, Playwright, local filesystem media adapter for development.

**Spec:** `docs/superpowers/specs/2026-08-14-product-completeness-remediation-design.md`

## Global Constraints

- Consume active workspace, typed notifications, versioned assignments, and grading contracts from earlier plans.
- Practice scheduling and placement are deterministic and usable without AI or network access.
- AI output is advisory, schema-validated, provenance-labeled, and never allowed to overwrite learner input or teacher evidence.
- Raw recordings are stored through a media adapter; database rows store metadata and ownership only.
- Progress is derived from immutable attempts/events; clients never submit XP, streaks, levels, or mastery totals.
- Privacy and recording consent are checked server-side before speaking media is accepted.
- Do not commit, push, or open a PR without explicit user authorization.

---

## File map

- `packages/db/prisma/schema.prisma`: preferences, placement, review cards, practice attempts/events, media, and celebrations.
- `packages/types/src/index.ts`: onboarding, practice, schedule, feedback, notification inbox, and progress contracts.
- `apps/web/src/features/student/onboarding`: onboarding and placement policies/UI.
- `apps/web/src/features/student/practice`: SRS scheduler, mode renderers, attempts, writing, and speaking.
- `apps/web/src/features/student/study-plan`: plan derivation and route UI.
- `apps/web/src/features/notifications`: inbox/read actions and preference projection.
- `apps/web/src/features/student/progress`: derived progress and celebrations.
- Learner routes under `apps/web/src/app/app` for onboarding, placement, study plan, review, practice, history, progress, and celebrations.

### Task 1: Add learner-loop persistence and contracts

**Files:**
- Modify: `packages/db/prisma/schema.prisma`
- Modify: `packages/types/src/index.ts`
- Create: `packages/db/src/learner-loop-schema.test.ts`

**Interfaces:**
- Produces: `UserPreference`, `PlacementAttempt`, `ReviewCard`, `PracticeAttempt`, `LearningEvent`, `MediaAsset`, and `CelebrationEvent`.
- Produces `PracticeMode`, `PracticeRating`, `ScheduleState`, and `FeedbackProvenance`.

- [ ] **Step 1: Write failing DMMF coverage**

```ts
it("stores scheduling, practice evidence, preferences, media, and celebrations", () => {
  for (const name of [
    "UserPreference",
    "PlacementAttempt",
    "ReviewCard",
    "PracticeAttempt",
    "LearningEvent",
    "MediaAsset",
    "CelebrationEvent",
  ]) expect(model(name)).toBeDefined();
  expect(fieldNames(model("ReviewCard"))).toEqual(
    expect.arrayContaining(["learningItemId", "dueAt", "intervalDays", "easeFactor", "lapseCount"]),
  );
});
```

- [ ] **Step 2: Run the schema test and confirm failure**

Run: `pnpm --filter @lingualoop/db test -- learner-loop-schema.test.ts`
Expected: FAIL because the models are absent.

- [ ] **Step 3: Add additive scheduling and evidence models**

```prisma
model ReviewCard {
  id             String   @id @default(cuid())
  userId         String
  learningItemId String   @unique
  dueAt          DateTime @default(now())
  intervalDays   Int      @default(0)
  easeFactor     Float    @default(2.5)
  repetition     Int      @default(0)
  lapseCount     Int      @default(0)
  updatedAt      DateTime @updatedAt

  user         User         @relation(fields: [userId], references: [id], onDelete: Cascade)
  learningItem LearningItem @relation(fields: [learningItemId], references: [id], onDelete: Cascade)
  attempts     PracticeAttempt[]

  @@index([userId, dueAt])
}

model PracticeAttempt {
  id          String   @id @default(cuid())
  reviewCardId String
  userId      String
  mode        String
  promptJson  String
  answerJson  String
  rating      String
  correct     Boolean
  feedbackJson String  @default("{}")
  createdAt   DateTime @default(now())

  reviewCard ReviewCard @relation(fields: [reviewCardId], references: [id], onDelete: Cascade)
  user       User       @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, createdAt])
}
```

Add preference, placement, media, event, and celebration models with user ownership and time indexes.

- [ ] **Step 4: Define shared learner contracts**

```ts
export type PracticeMode = "flashcard" | "gap_fill" | "sentence_build" | "listening" | "writing" | "speaking";
export type PracticeRating = "again" | "hard" | "good" | "easy";
export type FeedbackProvenance = "deterministic" | "ai" | "teacher";

export interface ScheduleState {
  dueAt: string;
  intervalDays: number;
  easeFactor: number;
  repetition: number;
  lapseCount: number;
}
```

- [ ] **Step 5: Generate, push, and run tests**

Run: `pnpm --filter @lingualoop/db db:generate`
Run: `pnpm db:push`
Run: `pnpm --filter @lingualoop/db test -- learner-loop-schema.test.ts`
Expected: PASS.

- [ ] **Step 6: Checkpoint without committing**

Record additive migration evidence.

### Task 2: Implement resumable onboarding and deterministic placement

**Files:**
- Create: `apps/web/src/features/student/onboarding/service.ts`
- Create: `apps/web/src/features/student/onboarding/service.test.ts`
- Create: `apps/web/src/features/student/onboarding/actions.ts`
- Create: `apps/web/src/features/student/onboarding/onboarding-form.tsx`
- Create: `apps/web/src/features/student/onboarding/onboarding-form.test.tsx`
- Create: `apps/web/src/app/app/onboarding/page.tsx`
- Create: `apps/web/src/app/app/placement/page.tsx`
- Modify: `apps/web/src/app/page.tsx`
- Modify: `apps/web/src/app/app/page.tsx`

**Interfaces:**
- Produces `getOnboardingState`, `saveOnboardingStep`, `startPlacement`, `submitPlacementAnswer`, `completePlacement`.

- [ ] **Step 1: Write failing service tests**

Cover step resume, unknown fields, consent timestamp, preference persistence, placement ownership, deterministic item order, duplicate answer, score bounds, per-skill results, and repeat-placement history.

```ts
it("derives per-skill levels from server-owned placement answers", async () => {
  const result = await completePlacement(db, { userId: "u1", attemptId: "p1", now });
  expect(result).toMatchObject({
    ok: true,
    levels: { Reading: expect.any(String), Listening: expect.any(String), Writing: expect.any(String), Speaking: expect.any(String) },
  });
});
```

- [ ] **Step 2: Run tests and confirm failure**

Run: `pnpm --filter @lingualoop/web test -- src/features/student/onboarding`
Expected: FAIL because onboarding services are missing.

- [ ] **Step 3: Implement step state and deterministic placement**

Steps collect native language, target exam/score/date, learning mode, tone/vibe, notification defaults, recording consent, and teacher visibility. Placement stores question snapshots and derives canonical CEFR per skill from a versioned scoring table.

- [ ] **Step 4: Build accessible resumable forms**

Use URL-addressable steps, labeled progress, Back/Continue, inline errors, live save status, and resume after refresh. Recording consent is opt-in and explained before speaking questions.

- [ ] **Step 5: Route incomplete learners correctly**

New learners without completed onboarding go to `/app/onboarding`; active learners are not forced through it again. A class join can occur before or after onboarding without losing either state.

- [ ] **Step 6: Run service/component tests**

Run: `pnpm --filter @lingualoop/web test -- src/features/student/onboarding`
Expected: all resume, consent, placement, repeat, and accessibility cases pass.

- [ ] **Step 7: Checkpoint without committing**

Record deterministic scoring evidence.

### Task 3: Build the deterministic SRS scheduler and review-card creation

**Files:**
- Create: `apps/web/src/features/student/practice/scheduler.ts`
- Create: `apps/web/src/features/student/practice/scheduler.test.ts`
- Create: `apps/web/src/features/student/practice/service.ts`
- Create: `apps/web/src/features/student/practice/service.test.ts`
- Modify: `apps/web/src/features/student/actions.ts`
- Modify: `apps/web/src/features/teacher/actions.ts`

**Interfaces:**
- Produces `scheduleNext(state, rating, now)`, `createReviewCardsForItems`, `getDueCards`, `recordPracticeAttempt`.

- [ ] **Step 1: Write scheduler golden tests**

```ts
it.each([
  ["again", 0, 1],
  ["hard", 1, 0],
  ["good", 3, 0],
  ["easy", 5, 0],
] as const)("schedules first %s rating deterministically", (rating, expectedDays, expectedLapses) => {
  expect(scheduleNext(initialState, rating, now)).toMatchObject({
    intervalDays: expectedDays,
    lapseCount: expectedLapses,
  });
});
```

Cover timezone boundary, ease bounds, repeated lapses, idempotent attempt ID, ownership, future card exclusion, and due ordering.

- [ ] **Step 2: Run scheduler/service tests and verify failure**

Run: `pnpm --filter @lingualoop/web test -- src/features/student/practice`
Expected: FAIL because scheduler/service do not exist.

- [ ] **Step 3: Implement pure scheduling**

Clamp ease to 1.3–3.0. “Again” returns within the same day and increments lapse; other ratings increase interval deterministically. Store UTC instants and derive the learner’s local review day from saved timezone.

- [ ] **Step 4: Create cards in the same transaction as learning items**

Capture, teacher assignment, and deterministic starter content create one `ReviewCard` per new `LearningItem`. Retries use the unique `learningItemId` constraint and never duplicate cards.

- [ ] **Step 5: Implement exact-once practice recording**

Validate the prompt snapshot and user ownership, create `PracticeAttempt`, update schedule/status, and append `LearningEvent` in one transaction keyed by attempt ID.

- [ ] **Step 6: Run focused suites**

Run: `pnpm --filter @lingualoop/web test -- src/features/student/practice src/features/student/actions.test.ts`
Expected: all scheduling and creation cases pass.

- [ ] **Step 7: Checkpoint without committing**

Record deterministic repeatability and duplicate protection.

### Task 4: Deliver study plan, review queue, and practice modes

**Files:**
- Create: `apps/web/src/features/student/study-plan/service.ts`
- Create: `apps/web/src/features/student/study-plan/service.test.ts`
- Create: `apps/web/src/app/app/study-plan/page.tsx`
- Create: `apps/web/src/app/app/review/page.tsx`
- Create: `apps/web/src/app/app/practice/[cardId]/page.tsx`
- Create: `apps/web/src/features/student/practice/player.tsx`
- Create: `apps/web/src/features/student/practice/player.test.tsx`
- Modify: `apps/web/src/features/student/home.tsx`
- Modify: `apps/web/src/components/shell.tsx`

**Interfaces:**
- Produces `buildStudyPlan`, `getPracticePrompt`, `submitPracticeAction`.
- Consumes due-card and scheduling services.

- [ ] **Step 1: Write failing study-plan and player tests**

Cover empty cold start, due/overdue/upcoming grouping, lesson/aspect/skill filters, flashcard reveal, gap-fill, sentence build, listening fallback, retry, keyboard controls, and live feedback.

- [ ] **Step 2: Run tests and verify failure**

Run: `pnpm --filter @lingualoop/web test -- src/features/student/study-plan src/features/student/practice/player.test.tsx`
Expected: FAIL because routes/player are missing.

- [ ] **Step 3: Build server-derived study plan**

Prioritize overdue, assigned, weak-skill, and new cards with explicit reasons. Show estimated item count rather than unsupported time precision. Empty state creates or links to deterministic starter items and Session Capture.

- [ ] **Step 4: Implement aspect-aware practice prompts**

Vocabulary uses reveal/rating; Grammar/Preposition/Collocation/Phrasal verb use gap fill or sentence build; Pronunciation/Listening use owned media when available and text fallback; Idiom/Function use scenario prompts. All modes grade deterministically where possible.

- [ ] **Step 5: Make Home review items actionable**

Replace static rows with links to practice, due count, next action, and “Review all.” Add Study Plan and Review to learner navigation.

- [ ] **Step 6: Run component/service tests**

Run: `pnpm --filter @lingualoop/web test -- src/features/student/study-plan src/features/student/practice`
Expected: all modes, keyboard, empty, and retry cases pass.

- [ ] **Step 7: Checkpoint without committing**

Capture desktop/mobile practice evidence.

### Task 5: Add writing and speaking practice with safe fallback

**Files:**
- Modify: `packages/types/src/index.ts`
- Modify: `packages/ai/src/index.ts`
- Modify: `packages/ai/src/index.test.ts`
- Modify: `packages/ai/src/fallbacks.ts`
- Create: `apps/web/src/features/student/practice/writing-service.ts`
- Create: `apps/web/src/features/student/practice/writing-service.test.ts`
- Create: `apps/web/src/features/student/practice/speaking-service.ts`
- Create: `apps/web/src/features/student/practice/speaking-service.test.ts`
- Create: `apps/web/src/lib/media/storage.ts`
- Create: `apps/web/src/lib/media/local-storage.ts`
- Create: `apps/web/src/app/app/practice/writing/[attemptId]/page.tsx`
- Create: `apps/web/src/app/app/practice/speaking/[attemptId]/page.tsx`
- Create: `apps/web/src/features/student/practice/writing-practice.tsx`
- Create: `apps/web/src/features/student/practice/writing-practice.test.tsx`
- Create: `apps/web/src/features/student/practice/speaking-practice.tsx`
- Create: `apps/web/src/features/student/practice/speaking-practice.test.tsx`

**Interfaces:**
- Produces `SpeakingFeedback`, `gradeSpeaking`, `submitWriting`, `createSpeakingUpload`, `submitSpeaking`, and `MediaStorage`.
- Consumes the existing provider-neutral `gradeWriting` boundary and recording consent. `gradeSpeaking` accepts an optional provider transcript plus a learner-editable transcript; when speech transcription is unavailable it scores the validated transcript deterministically and labels the provenance as fallback rather than inventing audio-derived feedback.

- [ ] **Step 1: Write fallback and consent tests**

Cover no AI key, provider timeout, malformed output, minimal/rich responses, deterministic repeatability, schema validity, media type/size/checksum, ownership, consent denial, duplicate submission, and redaction.

- [ ] **Step 2: Run tests and confirm failure**

Run: `pnpm --filter @lingualoop/web test -- src/features/student/practice/writing-service.test.ts src/features/student/practice/speaking-service.test.ts`
Expected: FAIL because integration services are missing.

- [ ] **Step 3: Implement provider-neutral feedback services**

Persist learner response first, invoke AI/fallback outside the domain transaction, validate the result, then attach feedback with provenance and limitations. A provider failure returns deterministic structure and never discards the learner attempt.

- [ ] **Step 4: Implement local media storage boundary**

```ts
export interface MediaStorage {
  put(input: { ownerId: string; bytes: Uint8Array; mimeType: string; purpose: "speaking_attempt" }): Promise<StoredMedia>;
  getAuthorized(input: { ownerId: string; mediaId: string }): Promise<Uint8Array | null>;
  delete(input: { ownerId: string; mediaId: string }): Promise<void>;
}
```

Validate detected MIME, maximum duration/bytes, checksum, path containment, and owner before persistence.

- [ ] **Step 5: Build accessible writing and recording UIs**

Writing preserves text through retry and shows criteria, corrections, provenance, and limitations. Speaking provides consent gate, record/stop/playback/delete, upload progress, transcript, criteria, fallback status, and keyboard labels.

- [ ] **Step 6: Run service/component tests**

Run: `pnpm --filter @lingualoop/web test -- src/features/student/practice`
Expected: consent, storage, fallback, retry, and accessible-control cases pass.

- [ ] **Step 7: Checkpoint without committing**

Record no-key and provider-failure evidence.

### Task 6: Deliver notification inbox and preference-aware read state

**Files:**
- Modify: `apps/web/src/features/notifications/service.ts`
- Modify: `apps/web/src/features/notifications/service.test.ts`
- Create: `apps/web/src/features/notifications/actions.ts`
- Create: `apps/web/src/features/notifications/inbox.tsx`
- Create: `apps/web/src/features/notifications/inbox.test.tsx`
- Create: `apps/web/src/app/notifications/page.tsx`
- Modify: `apps/web/src/features/student/home.tsx`

**Interfaces:**
- Produces `listNotifications`, `markNotificationRead`, `markAllNotificationsRead`, `updateNotificationPreferences`.

- [ ] **Step 1: Write failing ownership/read-state tests**

```ts
it("marks only the signed-in recipient notification read", async () => {
  await expect(markNotificationRead(db, { userId: "u1", notificationId: "n1", now })).resolves.toEqual({ ok: true });
  expect(db.notification.updateMany).toHaveBeenCalledWith({
    where: { id: "n1", userId: "u1", readAt: null },
    data: { readAt: now },
  });
});
```

Cover foreign notification, replay, mark-all, kind filter, cursor pagination, preference suppression, valid internal href, and unread count.

- [ ] **Step 2: Run tests and confirm failure**

Run: `pnpm --filter @lingualoop/web test -- src/features/notifications`
Expected: new inbox/read cases fail.

- [ ] **Step 3: Implement inbox/read services**

Read state is idempotent. Hrefs must start with an allowed internal route prefix. Preferences suppress optional reminders but never security, class membership, assignment, grading, or account events.

- [ ] **Step 4: Build inbox route and header integration**

Render unread/all plus teacher/class/reminder categories, grouped dates, useful action links, mark-one/all, pagination, and empty state. Header unread count revalidates after reads.

- [ ] **Step 5: Replace Home notification duplication**

Home shows a concise recent preview with “View all,” using the same read model and validated copy.

- [ ] **Step 6: Run notification tests**

Run: `pnpm --filter @lingualoop/web test -- src/features/notifications src/components/shell.test.tsx`
Expected: ownership, read, badge, keyboard, and preference cases pass.

- [ ] **Step 7: Checkpoint without committing**

Record learner and teacher inbox evidence.

### Task 7: Derive progress, streaks, and accessible celebrations

**Files:**
- Create: `apps/web/src/features/student/progress/service.ts`
- Create: `apps/web/src/features/student/progress/service.test.ts`
- Create: `apps/web/src/features/student/progress/progress-dashboard.tsx`
- Create: `apps/web/src/features/student/progress/progress-dashboard.test.tsx`
- Modify: `apps/web/src/app/app/progress/page.tsx`
- Create: `apps/web/src/app/app/celebrations/[eventId]/page.tsx`
- Modify: `apps/web/src/features/student/home.tsx`

**Interfaces:**
- Produces `buildLearnerProgress`, `recordDerivedProgressSnapshot`, `createCelebrationIfThresholdCrossed`.

- [ ] **Step 1: Write failing derivation tests**

Cover completed/expired/pending attempts, practice events, teacher override precedence, placement provenance, streak day boundaries, hidden/incomplete evidence, threshold replay, and no client-supplied XP.

- [ ] **Step 2: Run tests and confirm failure**

Run: `pnpm --filter @lingualoop/web test -- src/features/student/progress`
Expected: FAIL because derived progress service is missing.

- [ ] **Step 3: Implement evidence-based aggregation**

Compute activity, completion, per-skill evidence, current canonical CEFR, active display-scheme label, streak, and earned XP from immutable events. Every displayed score links to its source type/date.

- [ ] **Step 4: Replace hardcoded target and teacher copy**

Home reads target exam/score/date from preferences and active instructor/class from membership context. Empty states use neutral dynamic copy.

- [ ] **Step 5: Build dashboard and celebration**

Progress includes skill provenance, activity trend, completed tests/practice, next goal, and honest empty states. Celebration records once per threshold and renders animated or reduced-motion presentation based on saved vibe and OS preference.

- [ ] **Step 6: Run progress/component tests**

Run: `pnpm --filter @lingualoop/web test -- src/features/student/progress src/features/student/home`
Expected: derivation, provenance, target binding, and reduced-motion cases pass.

- [ ] **Step 7: Checkpoint without committing**

Record evidence traceability.

### Task 8: Prove onboarding-to-practice-to-progress journeys

**Files:**
- Create: `apps/web/e2e/learner-loop.spec.ts`
- Create: `apps/web/e2e/notifications.spec.ts`
- Modify: `docs/reviews/implementation/requirements-matrix.md`

**Interfaces:**
- Consumes Tasks 1–7.
- Produces release evidence.

- [ ] **Step 1: Write end-to-end journeys**

Cover new learner onboarding/resume, placement, starter/captured item card creation, study plan, four deterministic practice modes, SRS update, writing no-key fallback, speaking consent denial/success, notification read state, progress provenance, celebration reduced motion, another learner’s card/result denial, and mobile keyboard use.

- [ ] **Step 2: Run new E2E files until product journeys pass**

Run: `pnpm --filter @lingualoop/web e2e -- e2e/learner-loop.spec.ts e2e/notifications.spec.ts`
Expected: all journeys pass with owned-media and DB fixture cleanup.

- [ ] **Step 3: Run the full release gate without an AI key**

Run: `pnpm test`
Run: `pnpm lint`
Run: `pnpm build`
Run: `pnpm --filter @lingualoop/web e2e`
Run: `pnpm audit --prod`
Expected: all commands pass with AI disabled.

- [ ] **Step 4: Run focused provider-success and provider-failure tests with a mocked adapter**

Expected: both paths return schema-valid, provenance-labeled results and create terminal AI log records.

- [ ] **Step 5: Update requirements traceability**

Map mockups 03–11, 13, 20–23, and 27 to routes, services, models, and tests.

- [ ] **Step 6: Independent review checkpoint**

Review scheduling math, consent/media safety, AI degradation, progress provenance, privacy, notification ownership, accessibility, and mobile behavior. Resolve all Critical and Important findings.

- [ ] **Step 7: Checkpoint without committing**

Leave verified changes uncommitted without explicit permission.
