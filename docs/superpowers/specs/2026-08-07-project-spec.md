# LinguaLoop Project Specification

**Date:** 2026-08-07  
**Status:** Build-ready architecture specification  
**Source of truth:** This document defines product and engineering behavior. The 31 files in `docs/design/` remain the visual and interaction reference.

## 1. Goal

Turn LinguaLoop from 31 high-fidelity static HTML mockups into a real, maintainable English-learning application. Learners practice teacher-created lessons and tests, capture their own lesson notes, review with spaced repetition, and see progress. Teachers create type-aware language items, assemble and assign versioned lessons and tests, choose level schemes, override learner levels, and track engagement and outcomes.

The first runnable release must preserve the Stitch “Vibrant Scholastic” look while replacing all demo-only state with authenticated, tenant-scoped data and explicit service contracts.

## 2. Current baseline

- `docs/design/01` through `31` cover teacher, learner, authentication, workspace join/switching, account settings, level schemes, lesson/test builders, student testing, and the type-aware item composer.
- The mockups use standalone HTML, Tailwind CDN configuration, and `docs/design/lingualoop.js`; they have no backend, durable identity, authorization, persistence, or real AI.
- Screens 29, 30, and 31 define the intended authentication, join/workspace, and account surfaces. Screen 28 defines global and per-skill level schemes. Screen 24 defines the nine language-item aspects and their type-specific fields.
- `docs/reviews/` and `docs/superpowers/specs/2026-08-07-product-shell-gaps.md` are design input, not runtime dependencies.
- Existing design files and reviews stay in `docs/`; application code must not be mixed into the design-artifact tree.

## 3. Scope and boundaries

### In scope

- One responsive web application implementing all 31 existing screen concepts as real routes.
- Credential registration, sign-in, sign-out, verification/recovery token flows, signed cookie sessions, and authorized workspace switching.
- Organization, class, membership, lesson, test, assignment, practice, SRS, progress, notification, media, messaging, challenge, and account data.
- Learner flow: onboarding/placement, session capture, study plan, lesson library/review, practice, tests, writing/speaking feedback, notifications, and progress.
- Teacher flow: dashboard, roster/student detail, notes, language-item composer, lesson/test builders, assignments, level schemes/overrides, reports, messages, leaderboard, and challenges.
- Optional AI features with deterministic local fallbacks and complete job logging.
- SQLite for zero-service local development and PostgreSQL for production.

### Explicitly outside this release

- School-administration screens 32–40 proposed in the product-shell gap audit, billing, seat management, SCIM, and platform-admin tooling.
- Production Clerk or Microsoft Entra integration. The authentication boundary must make either a replaceable provider, but the runnable MVP uses local credentials.
- Native mobile applications, offline synchronization, real-time multiplayer behavior, and a general-purpose content marketplace.
- Automated speech-to-text. Speaking grading accepts a transcript plus optional media reference; media storage and a later transcription adapter remain separate concerns.

## 4. Engineering principles

### Clean code

- TypeScript is strict across the monorepo. Production code must contain no explicit or implicit `any`; unknown external input is `unknown` until validated.
- Every boundary has an explicit contract: Zod schemas for environment variables, route input/output, JSON database fields, AI input/output, and form payloads.
- Modules are small and single-purpose. Route handlers translate HTTP only; services own use cases and authorization; repositories/Prisma own persistence; components render UI.
- Server Components are the default. Client Components are used only for browser state, progressive forms, media controls, and other interaction boundaries.
- Server Components call application services directly. Browser code calls versioned route handlers; the server never makes HTTP calls back into itself.
- Cross-feature imports go through public feature entry points or shared packages. Features do not reach into another feature’s internal folders.
- Errors are explicit typed results, never swallowed exceptions or ad hoc strings.

### Clean tree

- The repository is a pnpm workspace orchestrated by Turborepo.
- Application modules follow a feature-based architecture with product capabilities as the primary boundary.
- Runtime code lives only in `apps/` and `packages/`. Design mockups, reviews, specifications, and phase-review records live only in `docs/`.
- Generated Prisma clients and generated provider schemas have named output directories and are ignored where appropriate. Hand-authored source is never placed under a generated directory.
- Root configuration is minimal and shared; package-specific configuration extends it rather than copying it.

## 5. Repository architecture

```text
lingualoop/
├── apps/
│   └── web/
│       ├── src/
│       │   ├── app/
│       │   │   ├── (public)/
│       │   │   ├── (auth)/
│       │   │   ├── (authenticated)/
│       │   │   ├── (learner)/
│       │   │   ├── (teacher)/
│       │   │   └── api/v1/
│       │   ├── features/
│       │   │   ├── auth/
│       │   │   ├── workspaces/
│       │   │   ├── onboarding/
│       │   │   ├── lessons/
│       │   │   ├── practice/
│       │   │   ├── tests/
│       │   │   ├── progress/
│       │   │   ├── students/
│       │   │   ├── levels/
│       │   │   ├── engagement/
│       │   │   ├── notifications/
│       │   │   ├── media/
│       │   │   └── ai/
│       │   ├── components/
│       │   └── lib/
│       └── public/
├── packages/
│   ├── db/
│   │   ├── prisma/
│   │   │   ├── models.prisma
│   │   │   ├── providers/
│   │   │   └── generated/
│   │   ├── scripts/
│   │   └── src/
│   ├── ai/
│   │   └── src/
│   │       ├── core/
│   │       ├── providers/
│   │       └── features/
│   ├── types/
│   │   └── src/
│   └── ui/
│       └── src/
│           ├── tokens/
│           ├── primitives/
│           └── patterns/
├── docs/
│   ├── design/
│   ├── reviews/
│   └── superpowers/specs/
├── pnpm-workspace.yaml
├── turbo.json
├── tsconfig.base.json
├── eslint.config.mjs
└── package.json
```

`apps/web/src/features/*` is organized by product capability, not by a global controllers/services/repositories split. A feature may contain `components/`, `server/`, `schemas/`, and `__tests__/`; it exposes only the symbols other features are allowed to use.

### Package responsibilities

- `@lingualoop/web`: Next.js App Router UI, Server Components, thin route handlers, auth cookie transport, and feature orchestration.
- `@lingualoop/db`: Prisma schema source, provider-schema generation, clients, seed data, and transaction helpers. It contains no UI or HTTP logic.
- `@lingualoop/ai`: provider-neutral AI use cases, versioned prompts, strict output schemas, deterministic fallbacks, and an injected logging interface. It never imports the database package.
- `@lingualoop/types`: shared enums, discriminated unions, Zod contracts, typed result/error shapes, and identifiers. It contains no framework or database client.
- `@lingualoop/ui`: Vibrant Scholastic design tokens, accessible primitives, and reusable shell/state patterns. It contains no domain queries.

## 6. Application and API contracts

All use cases return a discriminated `Result` with either data or an `AppError`. Stable error codes include `VALIDATION_FAILED`, `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `RATE_LIMITED`, `DEPENDENCY_UNAVAILABLE`, and `INTERNAL_ERROR`. An error may include safe field errors and a request ID; stack traces and secrets never cross the HTTP boundary.

Every authorized use case receives an `ActorContext` containing `userId`, active `membershipId`, `organizationId`, role, and optional `classGroupId`. Authorization happens inside the service before its data query, and every tenant-owned query is constrained by `organizationId`. UI-only role checks are never authorization.

Route handlers live under `/api/v1`, validate request input, call one service, map its result to an HTTP status, and validate the response contract. Mutations use origin checks and same-site cookies. Idempotency keys are required for publish, assignment, submission, and AI-job creation operations that a browser may retry.

## 7. Route map from the 31 mockups

| Mockup | Real route(s) |
|---|---|
| 01 Teacher dashboard | `/teacher` |
| 02 Add notes | `/teacher/students/[studentId]/notes` |
| 03 Learner dashboard | `/learn` |
| 04 Session capture | `/learn/sessions/new` |
| 05 Study plan | `/learn/study-plan` |
| 06 Practice modes | `/learn/practice/[cardId]` |
| 07 Writing feedback | `/learn/practice/writing/[attemptId]` |
| 08 Speaking | `/learn/practice/speaking/[attemptId]` |
| 09 Progress | `/learn/progress` |
| 10 Onboarding | `/onboarding` |
| 11 Level-up | `/learn/celebrations/[eventId]` |
| 12 Student detail | `/teacher/students/[studentId]` |
| 13 Placement | `/onboarding/placement` |
| 14 Teacher students | `/teacher/students` |
| 15 Messages | `/teacher/messages` and `/teacher/messages/[conversationId]` |
| 16 Leaderboard | `/teacher/leaderboard` |
| 17 Challenges | `/teacher/challenges` and `/teacher/challenges/[challengeId]` |
| 18 Assignments | `/teacher/assignments` |
| 19 Reports | `/teacher/reports` |
| 20 My lessons | `/learn/lessons` |
| 21 Lesson detail | `/learn/lessons/[lessonId]` |
| 22 Language review | `/learn/lessons/[lessonId]/review` |
| 23 Notifications | `/learn/notifications` |
| 24 Add language items | `/teacher/items/new` |
| 25 Lesson builder | `/teacher/lessons/new` and `/teacher/lessons/[lessonId]/edit` |
| 26 Test builder | `/teacher/tests/new` and `/teacher/tests/[testId]/edit` |
| 27 Student test | `/learn/tests/[assignmentId]` |
| 28 Level schemes | `/teacher/settings/levels` |
| 29 Auth/recovery | `/auth/sign-in`, `/auth/register`, `/auth/verify`, `/auth/forgot-password`, `/auth/reset-password` |
| 30 Join/workspace | `/join/[code]` and `/workspaces` |
| 31 Account settings | `/account` |

## 8. Data model

All primary keys are opaque strings. Mutable records have `createdAt` and `updatedAt`; stateful records also have explicit status timestamps. Tenant-owned records carry `organizationId` directly where this improves authorization and indexing, even when the organization is reachable through a relation.

### Identity and tenancy

- `Organization`: tenant name, slug, status, default level scheme, and ownership metadata.
- `User`: normalized unique email, display name, password hash, `role` (`learner`, `teacher`, or `admin`) as the default onboarding persona, account status, and profile metadata. The user role controls initial UX only.
- `Membership`: authoritative authorization record connecting a user to an organization and optionally a class, with role, status, and joined date. A user may have multiple memberships and roles; workspace switching selects a membership rather than changing the user.
- `ClassGroup`: organization-owned class, teacher ownership, term/status, join-code policy, and default level scheme.
- `AuthSession`: user, signed-cookie session identifier hash, expiry, last use, revocation, and minimal device metadata.
- `AccountToken`: hashed, single-use verification or password-reset token with expiry.
- `ClassInvite`: hashed join code/token, target class, intended role/email when present, expiry, use limit, and revocation state.
- `UserPreference`: learning mode, vibe, target exam/date, per-skill goals, locale/timezone, notification settings, recording/AI consent, and consent timestamps.

`User.role` never grants access. `Membership.role` is the authorization source. Tenant admins are organization-scoped; a future platform-admin identity is a separate system concern.

### Lessons and teacher content

- `Lesson`: organization, creator, stable `seriesId`, integer `version`, title/topic, status (`draft` or `published`), level/skills, publication timestamp, and source metadata. `(seriesId, version)` is unique. Published versions are immutable; editing a published lesson creates the next draft version.
- `LessonItem`: lesson version, order, aspect, skill, level, and a validated type-specific `contentJson` payload.
- `LessonResource`: lesson version, resource kind, label, URL or media asset, order, and learner visibility.
- `TeacherNote`: author, target learner/class, optional lesson, body, visibility, and notification state.
- `StudySession`: learner capture containing source kind, sanitized notes, optional media, processing status, and resulting learning-item references.

`LessonItem.aspect` supports `Vocabulary`, `Grammar`, `Preposition`, `Collocation`, `PhrasalVerb`, `Pronunciation`, `Idiom`, `Function`, and `Listening`. `contentJson` is validated with a discriminated union:

| Aspect | Required/allowed type-specific fields |
|---|---|
| Vocabulary | term/phrase, meaning, example, pronunciation, part of speech |
| Grammar | structure/rule, usage, example, common mistake |
| Preposition | phrase, preposition, meaning, example |
| Collocation | collocation, meaning, example, register |
| PhrasalVerb | verb, particle, meaning, example, separable flag |
| Pronunciation | word/sound, IPA or stress, example, media asset |
| Idiom | idiom, meaning, example, origin/note |
| Function | function phrase, usage situation, example, register |
| Listening | title, URL or media asset, transcript, comprehension question, expected answer |

### Tests, assignments, and attempts

- `Test`: organization, creator, stable `seriesId`, version, title/instructions, status, level, timing/shuffle settings, and publication metadata. Published versions are immutable.
- `TestSection`: test version, order, title, instructions, and optional validated stimulus metadata.
- `Question`: section, order, type (`mcq`, `gapFill`, `reading`, `writing`, or `listening`), prompt, skill, level, points, validated `contentJson`, and validated `answerKeyJson`.
- `LessonAssignment`: immutable lesson version, target class or learner, assigner, availability/due dates, and status.
- `TestAssignment`: immutable test version, target class or learner, assigner, availability/due dates, attempt policy, and status.
- `TestAttempt`: assignment, learner, attempt number, lifecycle timestamps, validated answer snapshot, deterministic/AI/manual score components, rubric feedback, grading state, and grader provenance.
- `PracticeAttempt`: learner, learning item/card, exercise snapshot, answer, result, feedback, skill, duration, and provenance.

Assignments always reference published versions so later author edits cannot change assigned learner content. Objective answers are graded deterministically. Writing and speaking can use AI only when available and consented; otherwise the attempt returns a clearly labeled fallback result or awaits teacher review according to its rubric.

### Learning, levels, and progress

- `LearningItem`: learner-owned normalized study unit sourced from captured notes, a lesson item, teacher input, or assessment feedback; includes aspect, skill, level, content payload, source provenance, and lifecycle state.
- `SrsCard`: one card per learner/learning-item/mode combination, scheduling state, interval/ease, due date, lapse count, and last review.
- `LevelScheme`: organization-owned name, active flag, validated ordered level definitions, and optional per-skill ordered definitions for Reading, Listening, Writing, and Speaking.
- `CefrOverride`: learner, skill, CEFR value, source (`teacher` or `assessment`), actor/assessment reference, reason, effective timestamp, and supersession link. History is retained.
- `ProgressSnapshot`: learner/class/date window with validated aggregate metrics for skills, activity, completion, SRS, estimated exam bands, streaks, and XP. These are derived records, never the source of truth.
- `Notification`: recipient, type, payload, read/delivery state, and related entity references.

Level-scheme labels are presentation mappings. Canonical proficiency remains CEFR A1–C2 for comparison and AI contracts; custom/per-skill labels map to canonical bounds. Teacher overrides take precedence in the UI until reset or superseded and are always visibly labeled.

### Media, engagement, and AI operations

- `MediaAsset`: organization, uploader, purpose, storage key/URL, MIME type, size, checksum, processing state, and retention metadata. Database rows store references, not binary payloads.
- `Conversation` and `Message`: organization/class participants, sender, body, read state, and timestamps for screen 15.
- `Challenge` and `ChallengeParticipant`: class challenge rules, window, status, learner enrollment, and derived progress for screen 17. Screen 16’s leaderboard is derived from progress snapshots rather than stored as a second source of truth.
- `AiJobLog`: feature, prompt version, provider/model, input hash, status, fallback flag/reason, duration, token/cost metadata when available, error code, actor/organization, and related entity. Raw passwords, session tokens, full recordings, and unnecessary learner text are never logged.

### Database-provider strategy

Prisma’s provider is schema-level configuration, so it is not switched with a connection URL alone. `packages/db/prisma/models.prisma` is the single provider-neutral model source. A checked script combines it with a SQLite or PostgreSQL datasource/generator preamble and produces disposable schemas under `prisma/generated/`. Both generated schemas are validated in CI.

Local development uses SQLite and `prisma db push`; production uses PostgreSQL and committed PostgreSQL migrations with `prisma migrate deploy`. The shared model source avoids provider-specific arrays, native types, database-generated functions, and unsupported indexes. Zod validation enforces enum and JSON correctness consistently in both databases.

## 9. Authentication and authorization

- Passwords are hashed with bcrypt using a centrally configured work factor. Passwords are never logged or returned.
- Successful authentication creates an `AuthSession` and sets an opaque, HMAC-signed cookie containing only the session identifier. The server stores only a hash of the identifier.
- Cookies are `HttpOnly`, `Secure` in production, `SameSite=Lax`, path-scoped to `/`, and rotated after authentication and sensitive account changes. Expired/revoked sessions fail closed.
- Registration, sign-in, password reset, and join-code attempts are rate-limited. Authentication error copy does not reveal whether an account exists.
- Server layouts load and verify the active session and membership. Every mutation rechecks both; stale or revoked membership cookies cannot retain access.
- A dual-role user chooses among authorized memberships on `/workspaces`. Selecting a workspace rotates the active membership in the signed session. Direct navigation to another role returns `FORBIDDEN` and the denied state from mockup 30.
- Verification/recovery delivery is behind an email-delivery interface. Local development uses a console adapter that exposes links only in server output; production must configure a real provider.

### Clerk/Entra swap path

Only the `IdentityProvider` adapter owns credential verification and external claims. Application services consume a canonical `AuthenticatedIdentity` and resolve it to `User` plus `Membership`; they do not depend on bcrypt, Clerk, or Entra types. Replacing local credentials therefore requires a new adapter, callback routes, and subject-link records, while session, workspace, authorization, and domain services remain unchanged. Entra tenant/group claims must be mapped through explicit organization policy and never trusted as application roles without validation.

## 10. UI system and mockup migration

`@lingualoop/ui` encodes the mockup appearance as reusable tokens and accessible primitives:

- Primary `#ab3500`; primary container `#ff6b35`.
- Lexend for headings and Inter for body copy, loaded through Next.js font handling.
- Reading `#4361EE`, Listening `#4CC9F0`, Writing `#FB8B24`, and Speaking `#B5179E`, always paired with an icon/text cue rather than color alone.
- Surface, outline, error, spacing, radius, elevation, and motion tokens derived from the current Tailwind configurations.
- Glass-card treatment, bento grids, blur-blob accents, role shell/navigation, form controls, chips, stepper, modal, toast, data table, empty/loading/error/denied state, and responsive bottom navigation.

Tailwind consumes CSS variables exported by `@lingualoop/ui`; feature code may not repeat raw brand values. Primitives expose semantic props and forward accessible attributes. Feature components compose primitives and own domain copy. Mockup HTML is reference material and is not copied wholesale into React components.

Accessibility baseline: semantic landmarks/headings, keyboard-complete navigation, visible focus, associated labels and errors, dialog focus trapping/restoration, live regions for asynchronous status, alt text/captions where applicable, 44px touch targets, contrast meeting WCAG AA, reduced-motion support, and no color-only meaning.

## 11. AI architecture

AI is optional infrastructure. The application must boot and every core workflow must remain usable when `ANTHROPIC_API_KEY` is absent, invalid, rate-limited, or returns malformed output.

### Common execution contract

Each capability contains a versioned prompt template, Zod input/output schemas, a generated strict JSON Schema supplied to the provider, a deterministic fallback, and tests. Prompt identifiers are `parse_notes/v1`, `generate_exercise/v1`, `grade_writing/v1`, `grade_speaking/v1`, and `lesson_prep/v1`.

The runner validates input, chooses Anthropic only when configured and consent allows it, requests JSON constrained to the feature schema, validates the response, and permits one bounded correction attempt for invalid output. It then falls back deterministically on any provider/configuration/schema failure. Every path emits an `AiJobLog` through an injected logger and returns provenance (`provider`, `promptVersion`, `fallbackUsed`, and confidence/limitations).

### Capabilities

- `parse_notes`: turns student session notes into tagged `LearningItem` candidates with aspect, skill, canonical CEFR level, type-specific content, source span, and confidence. The fallback uses deterministic headings, punctuation, phrase patterns, and keyword rules; it never invents definitions not present in the notes.
- `generate_exercise`: creates one or more exercises for a validated learning item using the five `Question` types. The fallback selects stable templates by aspect and skill and derives answer keys only from stored item content.
- `grade_writing`: returns rubric criteria, evidence, actionable feedback, limitations, and an estimated score. The fallback calculates transparent text metrics and rubric coverage; it is labeled heuristic and does not claim an official exam score.
- `grade_speaking`: accepts transcript, rubric, and optional media metadata and returns the same structured rubric shape. The fallback analyzes transcript-only metrics and explicitly marks pronunciation/fluency dimensions unavailable when evidence is absent.
- `lesson_prep`: suggests type-aware language items, lesson sections, and quiz candidates from a teacher topic and target level. The fallback produces a deterministic outline and editable question scaffolds without fabricating sourced facts.

AI suggestions never publish, assign, or overwrite teacher content automatically. Teachers review and edit lesson-prep output; learners can see when feedback is heuristic or AI-assisted.

## 12. Error handling, observability, and privacy

- Expected failures return typed results. Unexpected exceptions are caught once at the route boundary, assigned a request ID, logged safely, and exposed as a generic error.
- Forms preserve safe user input and show field-level errors. Retryable actions are idempotent. Multi-record publish/assign operations run in transactions and return all-or-nothing outcomes.
- Loading, empty, denied, expired, dependency-unavailable, partial-feedback, and success states use shared UI patterns.
- Logs are structured and include request/job IDs, feature, duration, and safe actor/tenant identifiers. Sensitive content is redacted; AI logs prefer hashes and metadata.
- Media upload validates type and size, uses non-guessable keys, and never trusts a client MIME declaration alone. Authorization is checked when issuing upload/download access.
- Account export/deletion in screen 31 is represented as an explicit request lifecycle. Hard deletion does not silently destroy assignment or assessment integrity; personal data is anonymized according to a documented retention policy.

## 13. Quality gates

- Vitest covers shared contracts, service authorization and behavior, SRS/progress calculations, deterministic grading, all AI fallbacks, malformed AI responses, and no-key operation.
- React Testing Library covers interactive primitives and high-risk forms. A small browser smoke suite covers registration/sign-in, join/workspace authorization, teacher publish/assign, learner complete/submit, and account logout.
- ESLint rejects explicit `any`, unsafe TypeScript operations, invalid hooks, and forbidden package boundaries. Prettier owns formatting.
- Zod validates environment variables at process start. Server-only variables are never included in client bundles. `ANTHROPIC_API_KEY` is optional; session secret and database URL are required.
- CI runs schema generation/validation for SQLite and PostgreSQL, lint, format check, typecheck, unit/integration tests, production build, and browser smoke tests.
- Each implementation phase ends with deterministic checks followed by an independent LLM review of the specification, changed files, and check output. Blocking/high-confidence findings are fixed and the gate is rerun; the disposition is recorded under `docs/reviews/implementation/`.

## 14. Release acceptance criteria

The application is ready for its first runnable release when:

1. A clean checkout installs with pnpm, pushes the local SQLite schema, seeds representative users/classes/content, and starts without any external service or AI key.
2. Learner, teacher, and admin memberships cannot access each other’s routes or another organization’s records unless explicitly authorized.
3. All 31 mockup concepts have real routes using shared Vibrant Scholastic primitives and real persisted data; no route depends on `docs/design/lingualoop.js` or mock local storage.
4. A teacher can create type-aware items, publish immutable lesson/test versions, assign them, and see learner completion/progress.
5. A learner can join a class, complete onboarding, capture notes, receive learning items, practice/review, take an assigned test, and see clearly sourced progress.
6. All five AI capabilities return schema-valid results with and without `ANTHROPIC_API_KEY`, never block core workflows, and create safe `AiJobLog` records.
7. SQLite and PostgreSQL schemas validate from the same model source; local uses `db push`, while a PostgreSQL migration deploy succeeds in a clean verification database.
8. Lint, formatting, strict typecheck, Vitest, production build, accessibility checks, and critical browser smoke flows pass.
