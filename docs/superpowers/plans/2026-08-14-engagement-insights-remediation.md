# Engagement and Insights Remediation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete the 31-screen contract with scoped messaging, evidence-based reports, privacy-respecting leaderboards, teacher-created challenges, and understandable at-risk insights.

**Architecture:** Derive reports and rankings from immutable assignment, attempt, practice, and progress evidence rather than duplicating totals. Persist conversations/messages and challenge definitions/participation, enforce class membership for every read/write, and reuse typed notifications for new messages and challenge state changes.

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript, Prisma/SQLite, Zod, Vitest, React Testing Library, Playwright, accessible CSS/SVG charts.

**Spec:** `docs/superpowers/specs/2026-08-14-product-completeness-remediation-design.md`

## Global Constraints

- Consume active workspace, student privacy, assignments, practice events, progress, notifications, and audit contracts from prior plans.
- Report, leaderboard, and challenge values are derived from source evidence; clients never submit rank, XP totals, completion rates, or at-risk status.
- `leaderboardVisible=false` excludes a learner from identifiable rankings while preserving aggregate class totals.
- Messaging participants must share an active class membership or hold an authorized organization-admin scope.
- Teacher notes remain private and never appear in learner messages or reports.
- At-risk labels show their evidence and use neutral, actionable language; they are not medical or behavioral diagnoses.
- Charts remain understandable as text/table summaries and do not rely on color alone.
- Do not commit, push, or open a PR without explicit user authorization.

---

## File map

- `packages/db/prisma/schema.prisma`: conversations, participants, messages, challenges, and participants.
- `packages/types/src/index.ts`: message, report, leaderboard, challenge, and risk-evidence contracts.
- `apps/web/src/features/teacher/messages`: scoped conversation/message services and UI.
- `apps/web/src/features/teacher/reports`: aggregate report/risk services and UI.
- `apps/web/src/features/teacher/leaderboard`: privacy-aware ranking service and UI.
- `apps/web/src/features/teacher/challenges`: challenge lifecycle/progress services and UI.
- Teacher routes under `/teach/messages`, `/teach/reports`, `/teach/leaderboard`, and `/teach/challenges`.

### Task 1: Add communication and challenge persistence

**Files:**
- Modify: `packages/db/prisma/schema.prisma`
- Modify: `packages/types/src/index.ts`
- Create: `packages/db/src/engagement-schema.test.ts`

**Interfaces:**
- Produces `Conversation`, `ConversationParticipant`, `Message`, `Challenge`, and `ChallengeParticipant`.
- Produces `MessageView`, `ClassReportView`, `LeaderboardRow`, `RiskEvidence`, and `ChallengeView`.

- [ ] **Step 1: Write failing schema tests**

```ts
it("stores class-scoped conversations and challenge participation", () => {
  expect(fieldNames(model("Conversation"))).toEqual(expect.arrayContaining(["orgId", "classGroupId", "createdAt"]));
  expect(fieldNames(model("Message"))).toEqual(expect.arrayContaining(["conversationId", "senderId", "body", "createdAt"]));
  expect(fieldNames(model("Challenge"))).toEqual(
    expect.arrayContaining(["classGroupId", "kind", "startsAt", "endsAt", "targetValue", "status"]),
  );
  expect(model("ChallengeParticipant")).toBeDefined();
});
```

- [ ] **Step 2: Run and confirm failure**

Run: `pnpm --filter @lingualoop/db test -- engagement-schema.test.ts`
Expected: FAIL because the models are absent.

- [ ] **Step 3: Add additive models with participant constraints**

```prisma
model Conversation {
  id           String   @id @default(cuid())
  orgId        String
  classGroupId String
  subject      String   @default("")
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  participants ConversationParticipant[]
  messages     Message[]
  @@index([classGroupId, updatedAt])
}

model ConversationParticipant {
  conversationId String
  userId         String
  lastReadAt     DateTime?

  conversation Conversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)
  user         User         @relation(fields: [userId], references: [id], onDelete: Cascade)
  @@id([conversationId, userId])
}

model Message {
  id             String   @id @default(cuid())
  conversationId String
  senderId       String
  body           String
  createdAt      DateTime @default(now())

  conversation Conversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)
  sender       User         @relation(fields: [senderId], references: [id])
  @@index([conversationId, createdAt])
}
```

Add challenge and participation models with class/date/status indexes and unique challenge/learner participation.

- [ ] **Step 4: Define contracts with evidence fields**

```ts
export interface RiskEvidence {
  code: "overdue_assignments" | "declining_activity" | "low_recent_accuracy";
  label: string;
  detail: string;
  sourceHref: string;
}

export interface LeaderboardRow {
  learnerId: string | null;
  displayName: string;
  points: number;
  rank: number;
  isCurrentUser: boolean;
}
```

- [ ] **Step 5: Generate, push, and test**

Run: `pnpm --filter @lingualoop/db db:generate`
Run: `pnpm db:push`
Run: `pnpm --filter @lingualoop/db test -- engagement-schema.test.ts`
Expected: PASS.

- [ ] **Step 6: Checkpoint without committing**

Record schema evidence.

### Task 2: Implement scoped teacher-learner messaging

**Files:**
- Create: `apps/web/src/features/teacher/messages/service.ts`
- Create: `apps/web/src/features/teacher/messages/service.test.ts`
- Create: `apps/web/src/features/teacher/messages/actions.ts`
- Create: `apps/web/src/features/teacher/messages/conversation-list.tsx`
- Create: `apps/web/src/features/teacher/messages/conversation-list.test.tsx`
- Create: `apps/web/src/features/teacher/messages/conversation-thread.tsx`
- Create: `apps/web/src/features/teacher/messages/conversation-thread.test.tsx`
- Create: `apps/web/src/features/teacher/messages/message-composer.tsx`
- Create: `apps/web/src/features/teacher/messages/message-composer.test.tsx`
- Create: `apps/web/src/app/teach/messages/page.tsx`
- Create: `apps/web/src/app/teach/messages/[conversationId]/page.tsx`
- Create: `apps/web/src/app/app/messages/page.tsx`
- Create: `apps/web/src/app/app/messages/[conversationId]/page.tsx`

**Interfaces:**
- Produces `startConversation`, `listConversations`, `getConversation`, `sendMessage`, `markConversationRead`.

- [ ] **Step 1: Write failing participant/scope tests**

Cover shared-class success, foreign class, removed/suspended participant, sender not participant, duplicate conversation, body trim/length, pagination, unread count, replay, and notification destination.

```ts
it("rejects sending when the learner no longer has an active class membership", async () => {
  await expect(sendMessage(db, { actor: teacherScope, conversationId: "conv1", body: "Hello", now }))
    .resolves.toEqual({ ok: false, code: "conversation_unavailable" });
});
```

- [ ] **Step 2: Run tests and confirm failure**

Run: `pnpm --filter @lingualoop/web test -- src/features/teacher/messages`
Expected: FAIL because the messaging service is missing.

- [ ] **Step 3: Implement participant validation and idempotent sends**

Resolve conversation, participants, and active shared class before any read/write. Limit body to 5,000 trimmed characters. Store a client-generated message ID or idempotency key so retry does not duplicate.

- [ ] **Step 4: Build list, thread, and composer**

Provide search, unread filter, cursor pagination, date grouping, safe empty state, quick replies as editable text, live send status, retry, and keyboard/focus behavior. New messages emit typed notifications.

- [ ] **Step 5: Run messaging tests**

Run: `pnpm --filter @lingualoop/web test -- src/features/teacher/messages`
Expected: scope, participation, unread, pagination, retry, and accessibility cases pass.

- [ ] **Step 6: Checkpoint without committing**

Record cross-class denial and notification evidence.

### Task 3: Build evidence-based class reports and risk explanations

**Files:**
- Create: `apps/web/src/features/teacher/reports/service.ts`
- Create: `apps/web/src/features/teacher/reports/service.test.ts`
- Create: `apps/web/src/features/teacher/reports/report-dashboard.tsx`
- Create: `apps/web/src/features/teacher/reports/report-dashboard.test.tsx`
- Create: `apps/web/src/app/teach/reports/page.tsx`

**Interfaces:**
- Produces `buildClassReport(db, actor, window)`, `deriveRiskEvidence(input)`, and `exportClassReportCsv`.

- [ ] **Step 1: Write failing aggregation tests**

Cover class scope, completed vs expired/pending attempts, practice evidence, assignment completion, privacy-safe aggregates, date window, timezone boundary, no-data state, stable percentages, risk thresholds, and CSV formula escaping.

- [ ] **Step 2: Run tests and confirm failure**

Run: `pnpm --filter @lingualoop/web test -- src/features/teacher/reports`
Expected: FAIL because report services are absent.

- [ ] **Step 3: Implement source-evidence aggregation**

Compute active learners, completion, recent activity, per-skill evidence, overdue work, and trend buckets from deliveries, attempts, practice events, and progress snapshots. At-risk reasons require a minimum evidence count and include an internal drill-down href.

- [ ] **Step 4: Build accessible report presentation**

Render KPI cards, table-backed SVG trends, weekly activity summary, skill distribution, at-risk cards with reasons/actions, date filter, and CSV export. Every chart has headings, text summary, and data table toggle.

- [ ] **Step 5: Run service/component tests**

Run: `pnpm --filter @lingualoop/web test -- src/features/teacher/reports`
Expected: aggregation, threshold, CSV, no-data, and accessible chart cases pass.

- [ ] **Step 6: Checkpoint without committing**

Record source-to-metric traceability.

### Task 4: Implement privacy-aware leaderboard

**Files:**
- Create: `apps/web/src/features/teacher/leaderboard/service.ts`
- Create: `apps/web/src/features/teacher/leaderboard/service.test.ts`
- Create: `apps/web/src/features/teacher/leaderboard/leaderboard-view.tsx`
- Create: `apps/web/src/features/teacher/leaderboard/leaderboard-view.test.tsx`
- Create: `apps/web/src/app/teach/leaderboard/page.tsx`
- Create: `apps/web/src/app/app/leaderboard/page.tsx`
- Modify: `apps/web/src/features/account/profile-form.tsx`

**Interfaces:**
- Produces `buildLeaderboard`, `updateLeaderboardVisibility`.

- [ ] **Step 1: Write failing ranking/privacy tests**

Cover points derivation, ties with stable rank, hidden learner exclusion, current learner when hidden, suspended/removed exclusion, class scope, date window, no activity, and no client total.

- [ ] **Step 2: Run tests and confirm failure**

Run: `pnpm --filter @lingualoop/web test -- src/features/teacher/leaderboard`
Expected: FAIL because service is absent.

- [ ] **Step 3: Implement derived ranking**

Points come from `LearningEvent` types with a versioned server table. Use competition ranking for ties and deterministic secondary ordering only for display. Do not persist duplicate point totals.

- [ ] **Step 4: Build leaderboard and privacy control**

Render podium plus full list without relying on color/position alone. Learners can opt in/out from Account; hiding takes effect immediately and emits no public notification.

- [ ] **Step 5: Run service/component tests**

Run: `pnpm --filter @lingualoop/web test -- src/features/teacher/leaderboard src/features/account`
Expected: privacy, tie, derivation, and accessibility cases pass.

- [ ] **Step 6: Checkpoint without committing**

Record hidden-learner evidence.

### Task 5: Implement teacher challenges and derived participation

**Files:**
- Create: `apps/web/src/features/teacher/challenges/service.ts`
- Create: `apps/web/src/features/teacher/challenges/service.test.ts`
- Create: `apps/web/src/features/teacher/challenges/actions.ts`
- Create: `apps/web/src/features/teacher/challenges/challenge-list.tsx`
- Create: `apps/web/src/features/teacher/challenges/challenge-list.test.tsx`
- Create: `apps/web/src/features/teacher/challenges/challenge-editor.tsx`
- Create: `apps/web/src/features/teacher/challenges/challenge-editor.test.tsx`
- Create: `apps/web/src/features/teacher/challenges/challenge-detail.tsx`
- Create: `apps/web/src/features/teacher/challenges/challenge-detail.test.tsx`
- Create: `apps/web/src/app/teach/challenges/page.tsx`
- Create: `apps/web/src/app/teach/challenges/[challengeId]/page.tsx`
- Create: `apps/web/src/app/app/challenges/page.tsx`
- Create: `apps/web/src/app/app/challenges/[challengeId]/page.tsx`

**Interfaces:**
- Produces `createChallenge`, `publishChallenge`, `cancelChallenge`, `joinChallenge`, `buildChallengeProgress`, `completeChallengeWindow`.

- [ ] **Step 1: Write failing challenge-state tests**

Cover draft/published/active/completed/cancelled transitions, invalid dates/targets, class scope, duplicate join, hidden leaderboard behavior, event-derived progress, late event exclusion, cancelled notifications, and deterministic winner ties.

- [ ] **Step 2: Run tests and confirm failure**

Run: `pnpm --filter @lingualoop/web test -- src/features/teacher/challenges`
Expected: FAIL because challenge service is absent.

- [ ] **Step 3: Implement state machine and progress derivation**

```ts
const challengeTransitions = {
  draft: ["published", "cancelled"],
  published: ["active", "cancelled"],
  active: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
} as const;
```

Progress queries source learning events within the challenge window and class; it is not client-submitted.

- [ ] **Step 4: Build teacher and learner challenge UI**

Teacher creates kind, window, target, reward copy, and participation policy; review precedes publish. Learners see eligibility, join/leave policy, progress evidence, and accessible completion result. Typed notifications link to details.

- [ ] **Step 5: Run service/component tests**

Run: `pnpm --filter @lingualoop/web test -- src/features/teacher/challenges`
Expected: state, scope, progress, tie, and interaction cases pass.

- [ ] **Step 6: Checkpoint without committing**

Record derived-progress evidence.

### Task 6: Prove communication, reports, leaderboard, and challenges

**Files:**
- Create: `apps/web/e2e/engagement-insights.spec.ts`
- Modify: `docs/reviews/implementation/requirements-matrix.md`
- Modify: `apps/web/src/components/shell.tsx`

**Interfaces:**
- Consumes Tasks 1–5.
- Produces final 31-screen contract evidence.

- [ ] **Step 1: Write E2E journeys**

Cover teacher-to-learner message/reply/unread, removed-member denial, report date filter/source drill-down/CSV, risk explanation, leaderboard opt-in/out/tie, challenge create/publish/join/progress/complete/cancel, another-class denial, mobile layouts, keyboard use, and chart text alternatives.

- [ ] **Step 2: Run the new E2E suite**

Run: `pnpm --filter @lingualoop/web e2e -- e2e/engagement-insights.spec.ts`
Expected: all journeys pass with exact message/challenge/event cleanup.

- [ ] **Step 3: Run the full application gate**

Run: `pnpm test`
Run: `pnpm lint`
Run: `pnpm build`
Run: `pnpm --filter @lingualoop/web e2e`
Run: `pnpm audit --prod`
Expected: all commands pass.

- [ ] **Step 4: Run automated accessibility scans on critical journeys**

Scan login/join, learner home/practice, teacher roster/student detail, author/edit/assign, grading, notifications, account, admin, messages, reports, leaderboard, and challenges at desktop and mobile. Expected: no serious or critical violations.

- [ ] **Step 5: Complete requirements traceability**

Map mockups 15, 16, 17, and 19 and verify every mockup 01–31 now has route, service, persistence, and test evidence or a documented intentional deviation approved by the user.

- [ ] **Step 6: Independent final product review**

Review derived metrics, privacy, class scope, messaging participation, challenge state, accessibility, full requirements matrix, and operational readiness. Resolve every Critical and Important finding.

- [ ] **Step 7: Checkpoint without committing**

Report the complete verification output and leave changes uncommitted without explicit authorization.
