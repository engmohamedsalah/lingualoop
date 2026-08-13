# LinguaLoop Application Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace LinguaLoop’s 31 static mockups with a maintainable, authenticated, tenant-scoped application for learner practice and teacher content/assessment workflows.

**Architecture:** Build one pnpm/Turborepo monorepo with a Next.js App Router application and feature-based modules. Shared Zod contracts, Prisma persistence, optional provider-neutral AI, and Vibrant Scholastic UI primitives live in focused packages; Server Components call services directly and thin `/api/v1` handlers serve browser mutations.

**Tech Stack:** pnpm, Turborepo, Next.js App Router, React, strict TypeScript, Tailwind CSS, Zod, Prisma, SQLite locally, PostgreSQL in production, bcrypt, Vitest, React Testing Library, Playwright smoke tests, ESLint, and Prettier.

## Global Constraints

- The project specification is `docs/superpowers/specs/2026-08-07-project-spec.md`; `docs/design/01`–`31` are the visual/interaction reference.
- Do not modify or delete the static mockups while building the application.
- Use strict TypeScript with no explicit or implicit `any`; validate all external and JSON data with Zod.
- Keep route handlers thin, services authorization-aware, modules single-purpose, and cross-feature imports behind public entry points.
- Preserve the Stitch “Vibrant Scholastic” system: primary `#ab3500`, primary container `#ff6b35`, Lexend/Inter, skill colors, glass cards, and accessible responsive patterns.
- Core workflows must run without `ANTHROPIC_API_KEY`; every AI capability has a deterministic fallback and safe `AiJobLog` entry.
- Local data uses SQLite plus `prisma db push`; production uses PostgreSQL plus committed migrations and `prisma migrate deploy`.
- Do not commit, push, or open a pull request unless the user explicitly requests it.
- For every service or bug behavior: add a focused failing test, run it and observe the expected failure, implement the smallest correct behavior, then rerun the focused and affected suites.

## Verification loop used after every phase

1. Run that phase’s deterministic commands and retain concise output.
2. Give an independent LLM reviewer the project specification, this plan, the phase diff, and command output.
3. Ask the reviewer to check requirement coverage, tenant/role isolation, type safety, error paths, test quality, accessibility, and unnecessary complexity.
4. Fix blocking and high-confidence findings, record rejected findings with evidence, then rerun the deterministic gate.
5. Save the reviewed scope, evidence, findings, and dispositions in `docs/reviews/implementation/P{phase}-review.md`. A phase is not complete until this record exists and its acceptance criteria pass.

## Planned file map

- Root files own workspace orchestration and shared tooling only: `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `turbo.json`, `tsconfig.base.json`, `eslint.config.mjs`, `.prettierrc.json`, `.prettierignore`, `.gitignore`, `.env.example`.
- `apps/web/src/app/` owns routes/layouts; `apps/web/src/features/` owns product capabilities; `apps/web/src/lib/` owns web-wide infrastructure.
- `packages/types/src/` owns runtime-valid shared contracts and typed results.
- `packages/db/prisma/models.prisma` is the sole data-model source; provider preambles and generated schemas stay separated.
- `packages/ai/src/features/<capability>/` owns one AI capability’s schema, versioned prompt, fallback, and entry point.
- `packages/ui/src/tokens/`, `primitives/`, and `patterns/` own reusable visual behavior; feature copy and domain data stay in the web app.

---

## P0 — Monorepo, contracts, database, and UI foundation

### Task P0.1: Scaffold the workspace and web application

**Files:**

- Create: `package.json`
- Create: `pnpm-workspace.yaml`
- Create: `turbo.json`
- Create: `tsconfig.base.json`
- Create: `eslint.config.mjs`
- Create: `.prettierrc.json`
- Create: `.prettierignore`
- Modify: `.gitignore`
- Create: `.env.example`
- Create: `apps/web/package.json`
- Create: `apps/web/next.config.ts`
- Create: `apps/web/tsconfig.json`
- Create: `apps/web/postcss.config.mjs`
- Create: `apps/web/src/app/layout.tsx`
- Create: `apps/web/src/app/page.tsx`
- Create: `apps/web/src/app/globals.css`
- Create: `apps/web/src/lib/env.ts`
- Create: `apps/web/src/lib/request-id.ts`
- Create: `apps/web/vitest.config.ts`

**Interfaces:** Produces workspace scripts `dev`, `build`, `lint`, `format:check`, `typecheck`, and `test`; produces validated server environment used by later tasks.

- [ ] Pin the package manager in root `package.json`, declare only orchestration scripts at the root, and configure Turborepo task inputs/outputs without caching long-running development tasks.
- [ ] Enable TypeScript strictness, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, and package-boundary lint rules; make explicit `any` a lint error.
- [ ] Add Zod environment validation for `DATABASE_URL`, `SESSION_SECRET`, `APP_URL`, optional `ANTHROPIC_API_KEY`, and environment mode; expose a separate client-safe environment object.
- [ ] Add a minimal App Router root layout and health page that imports no design mockup JavaScript.
- [ ] Install with pnpm and run lint, typecheck, test, and production build.

**Acceptance:** A clean install produces a lockfile; `pnpm turbo run lint typecheck test build` succeeds; missing required server environment produces one readable startup error; no server secret appears in client output.

### Task P0.2: Define shared contracts and error semantics

**Files:**

- Create: `packages/types/package.json`
- Create: `packages/types/tsconfig.json`
- Create: `packages/types/src/result.ts`
- Create: `packages/types/src/errors.ts`
- Create: `packages/types/src/identifiers.ts`
- Create: `packages/types/src/auth.ts`
- Create: `packages/types/src/lessons.ts`
- Create: `packages/types/src/tests.ts`
- Create: `packages/types/src/learning.ts`
- Create: `packages/types/src/levels.ts`
- Create: `packages/types/src/engagement.ts`
- Create: `packages/types/src/ai.ts`
- Create: `packages/types/src/index.ts`
- Create: `packages/types/src/__tests__/contracts.test.ts`

**Interfaces:** Produces `Result<T, AppError>`, stable `AppErrorCode`, `ActorContext`, role/skill/CEFR enums, all LessonItem and Question discriminated unions, AI input/provenance types, and their Zod schemas.

- [ ] Write contract tests that reject unknown fields, malformed IDs, invalid role/skill values, mismatched item-aspect payloads, and mismatched question/answer-key payloads.
- [ ] Define the nine exact LessonItem aspect schemas and five exact Question type schemas from the project specification.
- [ ] Define API success/error envelopes and serialization-safe result helpers without framework dependencies.
- [ ] Export only intentional public symbols from `src/index.ts`; verify the package has no Next.js, Prisma, or AI-provider dependency.
- [ ] Run `pnpm --filter @lingualoop/types test` and package typecheck.

**Acceptance:** Invalid JSON cannot be represented as a validated contract; package output contains declarations; no production source uses `any`; the package can be imported by web, database adapters, and AI without cycles.

### Task P0.3: Build the provider-neutral Prisma foundation

**Files:**

- Create: `packages/db/package.json`
- Create: `packages/db/tsconfig.json`
- Create: `packages/db/prisma/models.prisma`
- Create: `packages/db/prisma/providers/sqlite.prisma`
- Create: `packages/db/prisma/providers/postgresql.prisma`
- Create: `packages/db/prisma.config.sqlite.ts`
- Create: `packages/db/prisma.config.postgresql.ts`
- Create: `packages/db/scripts/build-schemas.mts`
- Create: `packages/db/scripts/check-schema-parity.mts`
- Create: `packages/db/src/client.ts`
- Create: `packages/db/src/transactions.ts`
- Create: `packages/db/src/seed.ts`
- Create: `packages/db/src/index.ts`
- Create: `packages/db/src/__tests__/schema.test.ts`

**Interfaces:** Produces `db`, `withTransaction`, repeatable local seed identities/content, and scripts `schema:build`, `schema:validate`, `db:push:local`, `db:seed`, `db:migrate:dev`, and `db:migrate:deploy`.

- [ ] Add failing schema tests that require both providers to be generated from the same normalized model body and reject edits under `prisma/generated/` as source.
- [ ] Model every entity, enum, relation, uniqueness rule, index, and delete policy in section 8 of the project specification, including the supporting auth, preference, session, note, engagement, and practice entities.
- [ ] Keep `models.prisma` provider-neutral; make the build script prepend exactly one datasource/generator configuration for SQLite or PostgreSQL and write disposable outputs under `prisma/generated/`.
- [ ] Add a singleton client safe for Next.js development reloads and transaction helpers that do not leak Prisma types into domain contracts.
- [ ] Seed two organizations, learner/teacher/admin memberships, a dual-role user, class, level schemes, lesson/test versions, assignments, SRS cards, notifications, messages, challenge, and progress data matching the mockup names.
- [ ] Generate and validate both schemas, push a fresh SQLite database, run the seed twice, and verify the second run is idempotent.

**Acceptance:** One model source generates valid SQLite and PostgreSQL schemas; SQLite `db push` and seed succeed from an empty checkout; unique constraints prevent duplicate versions/attempt numbers/memberships; tenant and due-date query indexes exist; the seed supports all 31 routes.

### Task P0.4: Encode the Vibrant Scholastic UI system

**Files:**

- Create: `packages/ui/package.json`
- Create: `packages/ui/tsconfig.json`
- Create: `packages/ui/src/tokens/colors.css`
- Create: `packages/ui/src/tokens/typography.css`
- Create: `packages/ui/src/tokens/layout.css`
- Create: `packages/ui/src/primitives/button.tsx`
- Create: `packages/ui/src/primitives/card.tsx`
- Create: `packages/ui/src/primitives/input.tsx`
- Create: `packages/ui/src/primitives/select.tsx`
- Create: `packages/ui/src/primitives/chip.tsx`
- Create: `packages/ui/src/primitives/dialog.tsx`
- Create: `packages/ui/src/primitives/toast.tsx`
- Create: `packages/ui/src/patterns/app-shell.tsx`
- Create: `packages/ui/src/patterns/stepper.tsx`
- Create: `packages/ui/src/patterns/async-state.tsx`
- Create: `packages/ui/src/index.ts`
- Create: `packages/ui/src/__tests__/primitives.test.tsx`
- Create: `apps/web/src/components/brand-logo.tsx`
- Create: `apps/web/src/components/skill-badge.tsx`

**Interfaces:** Produces theme variables and accessible primitives/patterns with semantic variants; consumes no domain or database package.

- [ ] Add component tests for keyboard operation, focus restoration, labels/descriptions, live regions, disabled/loading behavior, and reduced motion.
- [ ] Extract canonical colors, type, spacing, radius, elevation, and motion from the mockups into CSS variables; connect them to Tailwind through the web global stylesheet.
- [ ] Implement glass cards, skill cues, buttons, controls, dialog, toast, stepper, app shell, and loading/empty/error/denied patterns without embedding learner/teacher copy.
- [ ] Load Lexend and Inter through Next.js font handling and ensure fallback rendering does not shift the shell materially.
- [ ] Add a development-only component gallery route at `/dev/ui` guarded to non-production environments.

**Acceptance:** Raw brand hex values are confined to token files; all interactive primitives work by keyboard and expose names/states; skill meaning has icon/text in addition to color; the gallery visually matches representative controls from screens 01, 03, 24, and 29.

### P0 phase gate

- [ ] Run `pnpm turbo run lint format:check typecheck test build`.
- [ ] Run both Prisma schema validations, local database push, and idempotent seed.
- [ ] Complete the LLM verification loop and save `docs/reviews/implementation/P0-review.md`.

**P0 acceptance:** A clean checkout can install, build, start against seeded SQLite, render the UI gallery, and validate both database providers with no application feature code depending on mockup JavaScript.

---

## P1 — Authentication, authorized workspaces, and product shells

### Task P1.1: Implement credential identity and signed sessions

**Files:**

- Create: `apps/web/src/features/auth/server/password.ts`
- Create: `apps/web/src/features/auth/server/session-cookie.ts`
- Create: `apps/web/src/features/auth/server/session-service.ts`
- Create: `apps/web/src/features/auth/server/account-token-service.ts`
- Create: `apps/web/src/features/auth/server/identity-provider.ts`
- Create: `apps/web/src/features/auth/server/local-identity-provider.ts`
- Create: `apps/web/src/features/auth/server/rate-limit.ts`
- Create: `apps/web/src/features/auth/server/require-session.ts`
- Create: `apps/web/src/features/auth/server/email-delivery.ts`
- Create: `apps/web/src/features/auth/server/console-email-delivery.ts`
- Create: `apps/web/src/features/auth/index.ts`
- Create: `apps/web/src/features/auth/__tests__/session-service.test.ts`
- Create: `apps/web/src/features/auth/__tests__/authorization.test.ts`
- Create: `apps/web/src/app/api/v1/auth/register/route.ts`
- Create: `apps/web/src/app/api/v1/auth/sign-in/route.ts`
- Create: `apps/web/src/app/api/v1/auth/sign-out/route.ts`
- Create: `apps/web/src/app/api/v1/auth/verify/route.ts`
- Create: `apps/web/src/app/api/v1/auth/forgot-password/route.ts`
- Create: `apps/web/src/app/api/v1/auth/reset-password/route.ts`

**Interfaces:** Produces `AuthenticatedIdentity`, `createSession`, `readSession`, `rotateSession`, `revokeSession`, and `requireSession`; cookie transport remains local to the web app.

- [ ] Write tests first for bcrypt verification, generic credential errors, signed-cookie tampering, expiry, revocation, rotation, one-use account tokens, and rate limits.
- [ ] Store only password hashes, session-identifier hashes, and account-token hashes; use constant-time signature verification and production cookie flags.
- [ ] Make route handlers validate shared contracts and delegate exactly one use case each.
- [ ] Document adapter responsibilities and subject linking in `apps/web/src/features/auth/README.md`, including the Clerk/Entra replacement sequence and claim-to-membership validation.
- [ ] Run focused auth tests and verify cookies through route-handler integration tests.

**Acceptance:** Register/sign-in/sign-out/verify/reset work against SQLite; tampered, expired, or revoked sessions fail closed; account enumeration is not exposed; local email links appear only in server output; domain services do not import bcrypt or external identity types.

### Task P1.2: Build auth and account routes from screens 29 and 31

**Files:**

- Create: `apps/web/src/app/(auth)/layout.tsx`
- Create: `apps/web/src/app/(auth)/auth/sign-in/page.tsx`
- Create: `apps/web/src/app/(auth)/auth/register/page.tsx`
- Create: `apps/web/src/app/(auth)/auth/verify/page.tsx`
- Create: `apps/web/src/app/(auth)/auth/forgot-password/page.tsx`
- Create: `apps/web/src/app/(auth)/auth/reset-password/page.tsx`
- Create: `apps/web/src/features/auth/components/sign-in-form.tsx`
- Create: `apps/web/src/features/auth/components/register-form.tsx`
- Create: `apps/web/src/features/auth/components/recovery-form.tsx`
- Create: `apps/web/src/features/auth/components/auth-status.tsx`
- Create: `apps/web/src/app/(authenticated)/account/page.tsx`
- Create: `apps/web/src/features/auth/components/account-form.tsx`
- Create: `apps/web/src/app/api/v1/account/route.ts`
- Create: `apps/web/src/app/api/v1/account/export/route.ts`
- Create: `apps/web/src/app/api/v1/account/deletion/route.ts`
- Create: `apps/web/src/features/auth/__tests__/account-service.test.ts`

**Interfaces:** Consumes session services and `UserPreference` persistence; produces real account/profile/privacy/export/deletion request behavior.

- [ ] Write form/service tests for field errors, safe input preservation, password change session rotation, consent timestamps, export ownership, and deletion lifecycle.
- [ ] Rebuild screen 29’s states as separate URL-addressable routes with server redirects for already authenticated users.
- [ ] Rebuild screen 31 using shared controls; persist profile, target exam/per-skill goals, timezone, preferences, notification settings, and recording/AI consent.
- [ ] Make data export return only the authenticated user’s scoped data and make deletion create a trackable request rather than cascading immediately.
- [ ] Verify keyboard and narrow-screen behavior against the static references.

**Acceptance:** Every screen 29/31 action has durable server behavior and typed feedback; sensitive changes rotate sessions; export/deletion cannot target another user; forms meet the accessibility baseline.

### Task P1.3: Implement memberships, join codes, workspace selection, and role shells

**Files:**

- Create: `apps/web/src/features/workspaces/server/workspace-service.ts`
- Create: `apps/web/src/features/workspaces/server/invite-service.ts`
- Create: `apps/web/src/features/workspaces/server/authorization.ts`
- Create: `apps/web/src/features/workspaces/components/workspace-picker.tsx`
- Create: `apps/web/src/features/workspaces/components/join-class-form.tsx`
- Create: `apps/web/src/features/workspaces/index.ts`
- Create: `apps/web/src/features/workspaces/__tests__/workspace-service.test.ts`
- Create: `apps/web/src/app/(public)/join/[code]/page.tsx`
- Create: `apps/web/src/app/(authenticated)/workspaces/page.tsx`
- Create: `apps/web/src/app/api/v1/workspaces/select/route.ts`
- Create: `apps/web/src/app/api/v1/join/preview/route.ts`
- Create: `apps/web/src/app/api/v1/join/accept/route.ts`
- Create: `apps/web/src/app/(learner)/layout.tsx`
- Create: `apps/web/src/app/(teacher)/layout.tsx`
- Create: `apps/web/src/components/learner-navigation.tsx`
- Create: `apps/web/src/components/teacher-navigation.tsx`

**Interfaces:** Produces `requireActor(allowedRoles)`, membership-scoped `ActorContext`, join preview/accept, and active-workspace rotation.

- [ ] Write tests first for valid, invalid, expired, revoked, exhausted, wrong-email, and already-used invites; cover dual-role switching and cross-organization denial.
- [ ] Make join preview disclose only class/organization/teacher display data and accept membership transactionally/idempotently.
- [ ] Rebuild screen 30’s join, success, workspace chooser, and denied states with server-derived authorization.
- [ ] Guard learner and teacher layouts with `requireActor`; never infer access from route names, client state, or `User.role`.
- [ ] Make both responsive navigations show only destinations allowed by the active membership and link account/workspace controls.

**Acceptance:** A role switch changes an authorized active membership, not a UI flag; direct cross-role/cross-tenant access returns the denied state; invite acceptance is race-safe and idempotent; screens 29–31 form a complete authenticated entry path.

### P1 phase gate

- [ ] Run the P0 gate plus focused auth/workspace route tests.
- [ ] Manually verify learner-only, teacher-only, dual-role, expired-session, and forbidden-link scenarios using seeded accounts.
- [ ] Complete the LLM verification loop and save `docs/reviews/implementation/P1-review.md`.

**P1 acceptance:** A new user can register, authenticate, join a class, select only authorized workspaces, update an account, and sign out; all protected routes fail closed and display the correct role shell.

---

## P2 — Learner spine

### Task P2.1: Implement onboarding, placement, and learner home

**Files:**

- Create: `apps/web/src/features/onboarding/server/onboarding-service.ts`
- Create: `apps/web/src/features/onboarding/server/placement-service.ts`
- Create: `apps/web/src/features/onboarding/components/onboarding-form.tsx`
- Create: `apps/web/src/features/onboarding/components/placement-test.tsx`
- Create: `apps/web/src/features/onboarding/__tests__/placement-service.test.ts`
- Create: `apps/web/src/app/(learner)/onboarding/page.tsx`
- Create: `apps/web/src/app/(learner)/onboarding/placement/page.tsx`
- Create: `apps/web/src/features/progress/server/learner-home-service.ts`
- Create: `apps/web/src/app/(learner)/learn/page.tsx`

**Interfaces:** Produces persisted preferences, assessment-sourced `CefrOverride` records, starter study data, and a tenant-scoped learner-home view model.

- [ ] Write tests for incomplete onboarding, deterministic placement scoring, per-skill levels, repeat placement history, and another learner’s result denial.
- [ ] Implement screen 10 preferences/consent and screen 13 placement as resumable server-backed flows.
- [ ] Create starter learning items/cards when a learner has no assigned content so screen 03 has an honest cold-start state and immediate action.
- [ ] Build screen 03 from a single server view model with due cards, assignments, teacher note, streak, and progress summary.

**Acceptance:** First login resumes at the correct onboarding step; placement creates historical per-skill assessment records; learner home contains only the active learner’s data and has useful seeded/cold-start states.

### Task P2.2: Implement lesson library, capture, notifications, and learning-item creation

**Files:**

- Create: `apps/web/src/features/lessons/server/learner-lesson-service.ts`
- Create: `apps/web/src/features/lessons/server/session-capture-service.ts`
- Create: `apps/web/src/features/lessons/server/learning-item-service.ts`
- Create: `apps/web/src/features/lessons/components/session-capture-form.tsx`
- Create: `apps/web/src/features/lessons/components/lesson-card.tsx`
- Create: `apps/web/src/features/lessons/components/language-review.tsx`
- Create: `apps/web/src/features/lessons/__tests__/learner-lesson-service.test.ts`
- Create: `apps/web/src/features/notifications/server/notification-service.ts`
- Create: `apps/web/src/features/notifications/components/notification-list.tsx`
- Create: `apps/web/src/features/media/server/object-storage.ts`
- Create: `apps/web/src/features/media/server/local-media-storage.ts`
- Create: `apps/web/src/features/media/server/media-service.ts`
- Create: `apps/web/src/features/media/__tests__/media-service.test.ts`
- Create: `apps/web/src/app/(learner)/learn/sessions/new/page.tsx`
- Create: `apps/web/src/app/(learner)/learn/lessons/page.tsx`
- Create: `apps/web/src/app/(learner)/learn/lessons/[lessonId]/page.tsx`
- Create: `apps/web/src/app/(learner)/learn/lessons/[lessonId]/review/page.tsx`
- Create: `apps/web/src/app/(learner)/learn/notifications/page.tsx`
- Create: `apps/web/src/app/api/v1/sessions/route.ts`
- Create: `apps/web/src/app/api/v1/media/upload/route.ts`
- Create: `apps/web/src/app/api/v1/media/[assetId]/route.ts`
- Create: `apps/web/src/app/api/v1/notifications/[notificationId]/read/route.ts`

**Interfaces:** Produces `StudySession`, normalized `LearningItem` records, lesson list/detail/review view models, and notification read state. P4 may replace session parsing internally without changing these contracts.

- [ ] Write service tests for lesson visibility dates, immutable version reads, capture idempotency, source provenance, notification ownership, and no-key parsing behavior.
- [ ] Rebuild screens 04, 20, 21, 22, and 23 using persisted data and shared async states.
- [ ] Validate media size, detected MIME type, checksum, tenant ownership, and purpose through an `ObjectStorage` interface; use an ignored local filesystem directory for the runnable MVP and store only `MediaAsset` metadata in Prisma.
- [ ] For P2, invoke the deterministic note parser through the stable AI interface; never block capture on an external key.
- [ ] Create learning items and initial SRS cards in one transaction, preserving exact source references and avoiding duplicates on retry.

**Acceptance:** A learner can capture notes, receive inspectable learning items/cards, browse only assigned/published lessons, review language, and mark owned notifications read; media access is tenant-scoped and content-validated; retries create no duplicates.

### Task P2.3: Implement study plan, SRS, multimode practice, and celebration

**Files:**

- Create: `apps/web/src/features/practice/server/srs-scheduler.ts`
- Create: `apps/web/src/features/practice/server/study-plan-service.ts`
- Create: `apps/web/src/features/practice/server/practice-service.ts`
- Create: `apps/web/src/features/practice/components/study-plan.tsx`
- Create: `apps/web/src/features/practice/components/practice-runner.tsx`
- Create: `apps/web/src/features/practice/components/mode-panel.tsx`
- Create: `apps/web/src/features/practice/components/level-celebration.tsx`
- Create: `apps/web/src/features/practice/__tests__/srs-scheduler.test.ts`
- Create: `apps/web/src/features/practice/__tests__/practice-service.test.ts`
- Create: `apps/web/src/app/(learner)/learn/study-plan/page.tsx`
- Create: `apps/web/src/app/(learner)/learn/practice/[cardId]/page.tsx`
- Create: `apps/web/src/app/(learner)/learn/celebrations/[eventId]/page.tsx`
- Create: `apps/web/src/app/api/v1/practice/attempts/route.ts`

**Interfaces:** Produces deterministic due-card ordering, `PracticeAttempt` recording, SRS updates, and a stored level/achievement event used by screen 11.

- [ ] Write scheduler tests for first review, correct/incorrect ratings, bounds, lapse handling, due ordering, and timezone-safe dates.
- [ ] Write service tests proving the learner owns the card, the submitted exercise matches its snapshot, and replayed attempt IDs are idempotent.
- [ ] Rebuild screens 05, 06, and 11; persist mode preference while keeping all four modes representations of the same learning item.
- [ ] Honor reduced motion and vibe settings in celebration without changing earned outcomes.

**Acceptance:** The same inputs always produce the same schedule; practice attempts atomically update the card and progress inputs; all modes are functional and accessible; a celebration is shown only for a persisted earned event.

### Task P2.4: Implement learner tests, writing/speaking attempts, and progress

**Files:**

- Create: `apps/web/src/features/tests/server/attempt-service.ts`
- Create: `apps/web/src/features/tests/server/objective-grader.ts`
- Create: `apps/web/src/features/tests/components/test-runner.tsx`
- Create: `apps/web/src/features/tests/components/writing-attempt.tsx`
- Create: `apps/web/src/features/tests/components/speaking-attempt.tsx`
- Create: `apps/web/src/features/tests/__tests__/attempt-service.test.ts`
- Create: `apps/web/src/features/tests/__tests__/objective-grader.test.ts`
- Create: `apps/web/src/features/progress/server/progress-service.ts`
- Create: `apps/web/src/features/progress/server/progress-snapshot.ts`
- Create: `apps/web/src/features/progress/components/progress-dashboard.tsx`
- Create: `apps/web/src/features/progress/__tests__/progress-service.test.ts`
- Create: `apps/web/src/app/(learner)/learn/tests/[assignmentId]/page.tsx`
- Create: `apps/web/src/app/(learner)/learn/practice/writing/[attemptId]/page.tsx`
- Create: `apps/web/src/app/(learner)/learn/practice/speaking/[attemptId]/page.tsx`
- Create: `apps/web/src/app/(learner)/learn/progress/page.tsx`
- Create: `apps/web/src/app/api/v1/test-attempts/route.ts`
- Create: `apps/web/src/app/api/v1/test-attempts/[attemptId]/submit/route.ts`

**Interfaces:** Produces attempt start/save/submit, deterministic objective grading, fallback rubric feedback, and derived progress snapshots. P4 enriches rubric grading behind the same service contract.

- [ ] Write tests for assignment availability, attempt limits, answer autosave ownership, immutable question snapshots, timer behavior, duplicate submit, answer-key secrecy, and objective scoring.
- [ ] Rebuild screen 27 with resumable attempts and server time; rebuild screens 07/08 with rubric/provenance states and no unsupported score claims.
- [ ] Derive progress/leaderboard inputs from attempts, assignments, and SRS events; never accept XP, scores, or completion percentages from the client.
- [ ] Rebuild screen 09 with canonical CEFR plus active scheme labels and visible assessment/teacher-override provenance.

**Acceptance:** A learner can start, resume, and submit only an available assigned test; objective grading is reproducible; writing/speaking remain usable without an AI key; progress numbers reconcile to source events and estimated bands are labeled.

### P2 phase gate

- [ ] Run the P1 gate plus learner service/unit tests and browser flows from onboarding through practice/test/progress.
- [ ] Verify empty, loading, validation, forbidden, expired assignment, retry, and AI-unavailable states at mobile and desktop widths.
- [ ] Complete the LLM verification loop and save `docs/reviews/implementation/P2-review.md`.

**P2 acceptance:** One seeded or newly joined learner can complete the full learner loop with durable, isolated data and without external AI.

---

## P3 — Teacher content tools, levels, assignments, and tracking

### Task P3.1: Implement teacher dashboard, roster, student detail, and notes

**Files:**

- Create: `apps/web/src/features/students/server/teacher-dashboard-service.ts`
- Create: `apps/web/src/features/students/server/roster-service.ts`
- Create: `apps/web/src/features/students/server/student-detail-service.ts`
- Create: `apps/web/src/features/students/server/teacher-note-service.ts`
- Create: `apps/web/src/features/students/components/teacher-dashboard.tsx`
- Create: `apps/web/src/features/students/components/student-table.tsx`
- Create: `apps/web/src/features/students/components/student-detail.tsx`
- Create: `apps/web/src/features/students/components/teacher-note-form.tsx`
- Create: `apps/web/src/features/students/__tests__/student-services.test.ts`
- Create: `apps/web/src/app/(teacher)/teacher/page.tsx`
- Create: `apps/web/src/app/(teacher)/teacher/students/page.tsx`
- Create: `apps/web/src/app/(teacher)/teacher/students/[studentId]/page.tsx`
- Create: `apps/web/src/app/(teacher)/teacher/students/[studentId]/notes/page.tsx`
- Create: `apps/web/src/app/api/v1/teacher/notes/route.ts`

**Interfaces:** Produces organization/class-scoped teacher view models and note creation with learner notification.

- [ ] Write tests for teacher/class scope, search/sort filters, unsubscribed/inactive learners, note visibility, and transactional notification creation.
- [ ] Rebuild screens 01, 02, 12, and 14 using derived progress and real membership data.
- [ ] Keep aggregation queries server-side and paginate roster/history; do not load organization-wide records and filter in React.

**Acceptance:** A teacher sees only authorized classes/learners, can inspect derived history and save a note once, and the learner receives a matching notification.

### Task P3.2: Implement the type-aware language-item composer

**Files:**

- Create: `apps/web/src/features/lessons/server/lesson-item-service.ts`
- Create: `apps/web/src/features/lessons/components/item-composer.tsx`
- Create: `apps/web/src/features/lessons/components/item-fields/vocabulary-fields.tsx`
- Create: `apps/web/src/features/lessons/components/item-fields/grammar-fields.tsx`
- Create: `apps/web/src/features/lessons/components/item-fields/preposition-fields.tsx`
- Create: `apps/web/src/features/lessons/components/item-fields/collocation-fields.tsx`
- Create: `apps/web/src/features/lessons/components/item-fields/phrasal-verb-fields.tsx`
- Create: `apps/web/src/features/lessons/components/item-fields/pronunciation-fields.tsx`
- Create: `apps/web/src/features/lessons/components/item-fields/idiom-fields.tsx`
- Create: `apps/web/src/features/lessons/components/item-fields/function-fields.tsx`
- Create: `apps/web/src/features/lessons/components/item-fields/listening-fields.tsx`
- Create: `apps/web/src/features/lessons/__tests__/lesson-item-service.test.ts`
- Create: `apps/web/src/app/(teacher)/teacher/items/new/page.tsx`
- Create: `apps/web/src/app/api/v1/teacher/items/route.ts`

**Interfaces:** Consumes the shared LessonItem discriminated union; produces validated draft items or assigned learning items with explicit recipients and provenance.

- [ ] Write one valid and at least two invalid test cases per aspect, plus authorization, media ownership, bulk retry, and recipient-scope cases.
- [ ] Rebuild screen 24 with one focused field component per aspect; switching aspect must not leak incompatible fields into the payload.
- [ ] Resolve active level-scheme labels for display while storing canonical CEFR and explicit custom mapping.
- [ ] Create lesson attachment or direct-recipient learning items transactionally; use idempotency for bulk send and notify only after success.

**Acceptance:** All nine composer modes match the mockup fields and shared schema; invalid type combinations never reach Prisma; cross-class recipients and foreign media are rejected; retried sends do not duplicate items/notifications.

### Task P3.3: Implement immutable lesson/test authoring and assignments

**Files:**

- Create: `apps/web/src/features/lessons/server/lesson-authoring-service.ts`
- Create: `apps/web/src/features/lessons/server/lesson-assignment-service.ts`
- Create: `apps/web/src/features/lessons/components/lesson-builder.tsx`
- Create: `apps/web/src/features/lessons/__tests__/lesson-authoring-service.test.ts`
- Create: `apps/web/src/features/tests/server/test-authoring-service.ts`
- Create: `apps/web/src/features/tests/server/test-assignment-service.ts`
- Create: `apps/web/src/features/tests/components/test-builder.tsx`
- Create: `apps/web/src/features/tests/components/question-editor.tsx`
- Create: `apps/web/src/features/tests/__tests__/test-authoring-service.test.ts`
- Create: `apps/web/src/features/students/server/assignment-list-service.ts`
- Create: `apps/web/src/app/(teacher)/teacher/lessons/new/page.tsx`
- Create: `apps/web/src/app/(teacher)/teacher/lessons/[lessonId]/edit/page.tsx`
- Create: `apps/web/src/app/(teacher)/teacher/tests/new/page.tsx`
- Create: `apps/web/src/app/(teacher)/teacher/tests/[testId]/edit/page.tsx`
- Create: `apps/web/src/app/(teacher)/teacher/assignments/page.tsx`
- Create: `apps/web/src/app/api/v1/teacher/lessons/route.ts`
- Create: `apps/web/src/app/api/v1/teacher/lessons/[lessonId]/publish/route.ts`
- Create: `apps/web/src/app/api/v1/teacher/tests/route.ts`
- Create: `apps/web/src/app/api/v1/teacher/tests/[testId]/publish/route.ts`
- Create: `apps/web/src/app/api/v1/teacher/assignments/route.ts`

**Interfaces:** Produces draft/save/publish/version operations and lesson/test assignment to learners/classes; published versions are immutable inputs to learner services.

- [ ] Write tests first for draft ownership, section/item/question order, publish validation, concurrent publish, version cloning, immutable assigned content, duplicate assignment, and due-date rules.
- [ ] Rebuild screen 25’s details/content/test/recipients/review steps and screen 26’s details/questions/assignment/review steps as resumable drafts.
- [ ] Implement the five question editors from the shared discriminated union and keep `answerKeyJson` server-only in learner reads.
- [ ] Rebuild screen 18 with filterable real assignments and status derived from availability, due dates, and attempts.
- [ ] Publish and assign in transactions; create learner notifications only after the immutable version and assignment exist.

**Acceptance:** Teachers can save drafts, publish version 1, clone/edit version 2, and prove an existing assignment still renders version 1; all question types validate; concurrent/retried publish and assign calls are safe.

### Task P3.4: Implement level schemes, overrides, reports, and engagement

**Files:**

- Create: `apps/web/src/features/levels/server/level-scheme-service.ts`
- Create: `apps/web/src/features/levels/server/cefr-override-service.ts`
- Create: `apps/web/src/features/levels/components/level-scheme-editor.tsx`
- Create: `apps/web/src/features/levels/components/cefr-override-form.tsx`
- Create: `apps/web/src/features/levels/__tests__/level-services.test.ts`
- Create: `apps/web/src/features/progress/server/teacher-report-service.ts`
- Create: `apps/web/src/features/engagement/server/messaging-service.ts`
- Create: `apps/web/src/features/engagement/server/leaderboard-service.ts`
- Create: `apps/web/src/features/engagement/server/challenge-service.ts`
- Create: `apps/web/src/features/engagement/components/messages.tsx`
- Create: `apps/web/src/features/engagement/components/leaderboard.tsx`
- Create: `apps/web/src/features/engagement/components/challenge-manager.tsx`
- Create: `apps/web/src/features/engagement/__tests__/engagement-services.test.ts`
- Create: `apps/web/src/app/(teacher)/teacher/settings/levels/page.tsx`
- Create: `apps/web/src/app/(teacher)/teacher/reports/page.tsx`
- Create: `apps/web/src/app/(teacher)/teacher/messages/page.tsx`
- Create: `apps/web/src/app/(teacher)/teacher/messages/[conversationId]/page.tsx`
- Create: `apps/web/src/app/(teacher)/teacher/leaderboard/page.tsx`
- Create: `apps/web/src/app/(teacher)/teacher/challenges/page.tsx`
- Create: `apps/web/src/app/(teacher)/teacher/challenges/[challengeId]/page.tsx`
- Create: `apps/web/src/app/api/v1/teacher/levels/route.ts`
- Create: `apps/web/src/app/api/v1/teacher/level-overrides/route.ts`
- Create: `apps/web/src/app/api/v1/teacher/messages/route.ts`
- Create: `apps/web/src/app/api/v1/teacher/challenges/route.ts`

**Interfaces:** Produces canonical-to-label resolution, override history, report aggregates, authorized conversations, derived leaderboard, and challenge lifecycle.

- [ ] Write tests for ordered unique level labels, per-skill mapping, active-scheme replacement, historical overrides/reset, report tenant scope, message participants, leaderboard privacy, and challenge windows.
- [ ] Rebuild screen 28 and connect its labels to screens 01, 09, 12, 18, 19, 24, and authoring forms without rewriting canonical CEFR history.
- [ ] Rebuild screens 15–17 and 19; derive leaderboard/report values from source progress rather than storing duplicate totals.
- [ ] Paginate messages/reports and enforce class membership for every read/write.

**Acceptance:** Level labels update consistently while canonical data remains stable; override provenance/history is visible; reports, messages, leaderboard, and challenges contain only authorized class data; all 31 mockup concepts now have real routes.

### P3 phase gate

- [ ] Run the P2 gate plus teacher service/unit tests and publish/assign browser flow.
- [ ] Execute a two-organization isolation matrix for roster, content, assignments, levels, reports, messages, challenges, media, and attempts.
- [ ] Compare every real route to its numbered mockup at desktop and narrow widths; record intentional deviations.
- [ ] Complete the LLM verification loop and save `docs/reviews/implementation/P3-review.md`.

**P3 acceptance:** A teacher can perform the complete content-to-assignment-to-progress loop, and every existing mockup has a data-backed, role-authorized implementation.

---

## P4 — Optional AI capabilities with deterministic degradation

### Task P4.1: Build the provider-neutral AI runner and five capability modules

**Files:**

- Create: `packages/ai/package.json`
- Create: `packages/ai/tsconfig.json`
- Create: `packages/ai/src/core/ai-job.ts`
- Create: `packages/ai/src/core/json-response.ts`
- Create: `packages/ai/src/core/json-schema.ts`
- Create: `packages/ai/src/core/prompt-template.ts`
- Create: `packages/ai/src/providers/anthropic-provider.ts`
- Create: `packages/ai/src/providers/noop-provider.ts`
- Create: `packages/ai/src/features/parse-notes/schema.ts`
- Create: `packages/ai/src/features/parse-notes/prompt.ts`
- Create: `packages/ai/src/features/parse-notes/fallback.ts`
- Create: `packages/ai/src/features/parse-notes/index.ts`
- Create: `packages/ai/src/features/generate-exercise/schema.ts`
- Create: `packages/ai/src/features/generate-exercise/prompt.ts`
- Create: `packages/ai/src/features/generate-exercise/fallback.ts`
- Create: `packages/ai/src/features/generate-exercise/index.ts`
- Create: `packages/ai/src/features/grade-writing/schema.ts`
- Create: `packages/ai/src/features/grade-writing/prompt.ts`
- Create: `packages/ai/src/features/grade-writing/fallback.ts`
- Create: `packages/ai/src/features/grade-writing/index.ts`
- Create: `packages/ai/src/features/grade-speaking/schema.ts`
- Create: `packages/ai/src/features/grade-speaking/prompt.ts`
- Create: `packages/ai/src/features/grade-speaking/fallback.ts`
- Create: `packages/ai/src/features/grade-speaking/index.ts`
- Create: `packages/ai/src/features/lesson-prep/schema.ts`
- Create: `packages/ai/src/features/lesson-prep/prompt.ts`
- Create: `packages/ai/src/features/lesson-prep/fallback.ts`
- Create: `packages/ai/src/features/lesson-prep/index.ts`
- Create: `packages/ai/src/index.ts`
- Create: `packages/ai/src/__tests__/ai-runner.test.ts`
- Create: `packages/ai/src/__tests__/fallbacks.test.ts`

**Interfaces:** Produces `parseNotes`, `generateExercise`, `gradeWriting`, `gradeSpeaking`, and `prepareLesson`; each accepts validated input plus injected provider/logger and returns schema-valid data with provenance.

- [ ] Write fallback golden tests before implementation for empty/minimal/rich input, deterministic repeatability, schema validity, no invention, and explicit limitations.
- [ ] Write runner tests for no key, provider success, timeout, rate limit, invalid JSON, schema mismatch, one correction attempt, fallback, and logger failure that does not hide the user result.
- [ ] Implement exact prompt IDs `parse_notes/v1`, `generate_exercise/v1`, `grade_writing/v1`, `grade_speaking/v1`, and `lesson_prep/v1`; keep prompt text and schemas adjacent.
- [ ] Generate strict JSON Schema from each Zod output schema, reject unsupported/ambiguous schema constructs, and send that schema with provider requests.
- [ ] Ensure the package has no Prisma/Next.js import and reads no process environment directly; configuration and logging are injected.
- [ ] Redact provider errors and return provider/prompt/fallback/confidence metadata on every result.

**Acceptance:** All five features return the same validated shape with key present, absent, invalid, or malformed provider output; fallbacks are deterministic; package tests prove no database/framework coupling.

### Task P4.2: Integrate AI into learner and teacher services with complete logging

**Files:**

- Create: `apps/web/src/features/ai/server/ai-runtime.ts`
- Create: `apps/web/src/features/ai/server/ai-job-logger.ts`
- Create: `apps/web/src/features/ai/server/ai-policy.ts`
- Create: `apps/web/src/features/ai/components/provenance-label.tsx`
- Create: `apps/web/src/features/ai/components/lesson-prep-assistant.tsx`
- Create: `apps/web/src/features/ai/__tests__/ai-integration.test.ts`
- Modify: `apps/web/src/features/lessons/server/session-capture-service.ts`
- Modify: `apps/web/src/features/practice/server/practice-service.ts`
- Modify: `apps/web/src/features/tests/server/attempt-service.ts`
- Modify: `apps/web/src/features/lessons/components/lesson-builder.tsx`
- Create: `apps/web/src/app/api/v1/ai/parse-notes/route.ts`
- Create: `apps/web/src/app/api/v1/ai/generate-exercise/route.ts`
- Create: `apps/web/src/app/api/v1/ai/grade-writing/route.ts`
- Create: `apps/web/src/app/api/v1/ai/grade-speaking/route.ts`
- Create: `apps/web/src/app/api/v1/ai/lesson-prep/route.ts`

**Interfaces:** Adapts web environment, consent/tenant policy, and Prisma `AiJobLog` persistence to `@lingualoop/ai`; preserves P2/P3 service signatures.

- [ ] Write integration tests for tenant/actor logging, consent denial, fallback reasons, related-entity links, idempotency, and redaction of learner text/tokens.
- [ ] Replace P2 deterministic-only calls with the configured runner while preserving fallback behavior and transactional domain writes.
- [ ] Add teacher lesson-prep suggestions as editable draft input only; require explicit review/save and never auto-publish or auto-assign.
- [ ] Display provenance/limitations on writing, speaking, generated practice, and lesson-prep results.
- [ ] Ensure each request creates one terminal `AiJobLog` even on provider or schema failure; never store raw secrets, passwords, or recordings.

**Acceptance:** Enabling/disabling `ANTHROPIC_API_KEY` requires no code change and breaks no route; every AI invocation is safely logged; consent and authorization precede provider calls; teachers retain control over generated content.

### P4 phase gate

- [ ] Run the P3 gate once without `ANTHROPIC_API_KEY` and once with a mocked provider covering success and failure.
- [ ] Inspect AI log rows for all five features and confirm redaction, terminal status, prompt version, fallback provenance, and tenant scope.
- [ ] Complete the LLM verification loop and save `docs/reviews/implementation/P4-review.md`.

**P4 acceptance:** AI improves the workflows when configured, degrades deterministically when unavailable, and never weakens authorization, validation, privacy, or teacher control.

---

## P5 — Test depth, accessibility, dual-database verification, and handoff

### Task P5.1: Complete service, route, component, and browser coverage

**Files:**

- Create: `apps/web/src/test/factories.ts`
- Create: `apps/web/src/test/database.ts`
- Create: `apps/web/src/test/auth.ts`
- Create: `apps/web/src/test/tenant-isolation.test.ts`
- Create: `apps/web/src/test/route-contracts.test.ts`
- Create: `apps/web/playwright.config.ts`
- Create: `apps/web/e2e/auth-workspace.spec.ts`
- Create: `apps/web/e2e/teacher-publish-assign.spec.ts`
- Create: `apps/web/e2e/learner-practice-test.spec.ts`
- Create: `apps/web/e2e/account-accessibility.spec.ts`
- Modify: `apps/web/package.json`
- Modify: `turbo.json`

**Interfaces:** Produces repeatable isolated test data, authenticated test actors, API contract coverage, and critical end-to-end evidence.

- [ ] Add a two-organization test matrix covering every tenant-owned service and every role combination.
- [ ] Add route-contract tests that send malformed/unknown fields and assert stable error codes, request IDs, status mappings, and no sensitive error details.
- [ ] Add browser flows for registration/join/switch, teacher create-publish-assign, learner capture-practice-submit-progress, and account/logout.
- [ ] Add automated keyboard/focus/accessible-name checks to critical forms/dialogs and an accessibility scanner to the four browser flows.
- [ ] Remove brittle timing waits; use visible state and server-created identifiers for browser assertions.

**Acceptance:** Tests fail on a deliberate tenant-scope removal, contract weakening, inaccessible dialog, or duplicate retry; critical flows pass against a fresh seeded SQLite database.

### Task P5.2: Verify PostgreSQL parity and operational documentation

**Files:**

- Create: `packages/db/prisma/migrations/`
- Create: `docs/architecture/auth-provider-swap.md`
- Create: `docs/architecture/data-model.md`
- Create: `docs/architecture/ai-contracts.md`
- Create: `docs/architecture/operations.md`
- Modify: `README.md`
- Modify: `.env.example`
- Modify: `package.json`

**Interfaces:** Produces a reproducible local setup, production migration path, Clerk/Entra handoff, AI operations guide, and final verification command.

- [ ] Generate the initial PostgreSQL migration from the canonical model source; apply it to an empty PostgreSQL verification database with `prisma migrate deploy`.
- [ ] Run seed plus core service suites against PostgreSQL and compare observable results with SQLite, including JSON, enums, transactions, uniqueness, dates, and ordering.
- [ ] Document local setup, environment meanings, database commands, backups/restore expectations, session-secret rotation, email adapter, AI disable/kill path, media retention, and troubleshooting.
- [ ] Document the exact identity-provider boundary and Clerk/Entra subject/membership mapping without changing the MVP provider.
- [ ] Add one root `verify` script that runs formatting, lint, strict typecheck, both schema validations, Vitest, production build, and browser smoke tests in the correct order.

**Acceptance:** A new developer can follow the README from clean checkout to seeded app; an empty PostgreSQL database migrates and passes the core suites; operations docs identify every required secret and graceful-degradation path.

### Task P5.3: Final requirements and tree audit

**Files:**

- Create: `docs/reviews/implementation/final-requirements-matrix.md`
- Modify only where findings require correction: files introduced in P0–P5

**Interfaces:** Produces traceability from every project-spec requirement and mockup number to implementation files and verification evidence.

- [ ] Map every section of the project specification and every mockup 01–31 to a route, service, contract, persistence model, and test/evidence entry.
- [ ] Scan production TypeScript for explicit/implicit `any`, unsafe casts, silent catches, unvalidated JSON, raw brand colors outside tokens, direct cross-feature internals, and server secrets in client modules; correct every confirmed issue.
- [ ] Scan the tree for generated artifacts, local databases, logs, uploaded media, duplicated configs, dead exports, and application code under `docs/`; correct ignore rules or placement.
- [ ] Run the root `verify` command from a clean generated state, then rerun the critical browser flows against the PostgreSQL verification database.
- [ ] Complete the final LLM verification loop and record every finding/disposition in the requirements matrix and `docs/reviews/implementation/P5-review.md`.

**Acceptance:** The requirements matrix has no uncovered item; the tree matches the specified ownership boundaries; SQLite and PostgreSQL verification pass; all quality gates are green; no commit/push/PR is performed without explicit user authorization.

### P5 phase gate

- [ ] Run `pnpm verify` from a clean generated state.
- [ ] Apply PostgreSQL migrations to an empty database and run core plus browser smoke tests.
- [ ] Complete the LLM verification loop and save `docs/reviews/implementation/P5-review.md` and `final-requirements-matrix.md`.

**P5 acceptance:** LinguaLoop satisfies the project specification with reproducible local and production-database verification, traceable coverage, accessible critical flows, and documented operating boundaries.
