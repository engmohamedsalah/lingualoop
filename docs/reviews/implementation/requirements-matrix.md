# Product completeness requirements matrix

Updated: 2026-08-15

This matrix links the product mockups and remediation releases to implemented routes, server-owned behavior, persistence, and executable evidence. `Planned` rows remain release work; they are not represented as complete.

| Mockup / capability | Status | Routes and UI | Service / policy | Persistence | Verification |
| --- | --- | --- | --- | --- | --- |
| Class-first terminology boundary | Implemented | user-facing app, notifications, errors, outbox copy, and E2E labels | exact migration allowlist rejects the retired class-context term; only the canonicalizing legacy URL remains | no persistence change | `user-facing-terminology.test.ts`, residual `rg` audit |
| 01 teacher dashboard and shell | Implemented | `/teach`, shared `Shell` header/sidebar | scoped session and active class resolution | `Membership`, `Notification` | `shell.test.tsx`, `teacher.spec.ts`, `class-membership.spec.ts` |
| 02 teacher students | Implemented | `/teach/students`, searchable/filterable roster, responsive table/cards | `teacher/students/service.ts` | `Membership`, CEFR evidence | `service.test.ts`, `roster.test.tsx`, `teacher-students.spec.ts` |
| 12 teacher notes | Implemented in student detail | `/teach/students/[studentId]` private note composer/history | `addTeacherNote` with org/class scope | `TeacherNote` | `service.test.ts`, `student-controls.test.tsx`, `teacher-students.spec.ts` |
| 14 student detail and access management | Implemented | `/teach/students/[studentId]`, privacy state, level override, suspend/reactivate/remove | `getStudentDetail`, `setLearnerLevel`, `changeMembershipStatus` | `CefrOverride`, `MembershipEvent` | student service/component tests and `teacher-students.spec.ts` |
| Class lifecycle | Implemented | `/choose-class`, `/join`, `/invite/[token]`, `/app/class`, `/teach/classes/[id]` | membership, join-code, request, invitation services | hashed `ClassJoinCode`, `ClassJoinRequest`, `ClassInvite`, `Membership` | class lifecycle schema/service tests and `class-membership.spec.ts` |
| Header notifications/account/logout | Implemented | notification badge, account menu, mobile navigation dialog | scoped notification count; revocable session logout | `Notification`, session cookie | shell/notification tests and mobile shell E2E |
| Lesson author/edit lifecycle | Implemented | `/teach/lessons/[id]`, `/edit`, item/resource editing, duplicate/reorder, version history/actions | scoped draft save, clone, publish, duplicate, archive policies | `LessonVersion`, version items/resources; published roots remain snapshots | lesson builder/service/version tests and `content-lifecycle.spec.ts` |
| Test author/edit lifecycle | Implemented | `/teach/tests/[id]`, `/edit`, typed questions, duplicate/reorder, version history/actions | scoped draft save, publish validation, clone/duplicate/archive policies | `TestVersion`, `VersionQuestion`; answer keys remain server-only | test builder/service/version tests and `content-lifecycle.spec.ts` |
| 18, 25 assignments and delivery | Implemented | `/teach/assignments`, preselected Assign action, date editing/cancellation, learner lesson status | recipient, active-membership, availability/due, cancellation, version-access policies | version-bound assignments, `LessonDelivery`, `TestDelivery` | assignment/assessment/delivery tests and content lifecycle E2E |
| 26, 27 grading and learner history | Implemented | `/teach/grading`, `/teach/grading/[attemptId]`, `/app/tests/history` | version-bound attempts, manual grade validation/finalization, scoped result visibility | `TestAttempt.testVersionId`, `ManualGrade`, grading notification | attempt/grading tests and `grading.spec.ts` |
| 03–11, 13, 20–23 learner loop/notifications | Implemented | `/app/onboarding`, `/app/placement`, `/app/study-plan`, `/app/review`, practice modes, progress/history, `/notifications` | deterministic placement, SRS scheduling, consent-gated media, provider fallback, evidence progress, typed notification filtering | `UserPreference`, `PlacementAttempt`, `ReviewCard`, `PracticeAttempt`, `LearningEvent`, `MediaAsset`, `CelebrationEvent` | learner-loop schema, onboarding, study-plan, practice, media, notification, and progress tests |
| Account and System Admin operations | Implemented | forgot/reset/verify, `/account`, security/data pages, and global `/admin` schools/classes/people/access/operations pages | opaque-only revocable sessions, identity-level `system_admin` authorization, global support reads, protected admin identities, data export, deletion review, and auditable anonymization | `User.platformRole`, `AuthSession`, `AccountToken`, `AccountDeletionRequest`, `AuditEvent`, `RateLimitBucket`, `EmailOutbox` | account, platform-access, admin overview/catalog/service, System Admin shell, and browser tests |
| System Admin read-only perspective previews | Implemented | `/admin/preview/[membershipId]` with explicit preview banner and safe exit | active teacher/learner membership lookup; sanitized aggregate projection; no session rotation, private data, or mutation actions | preview-open audit event only | preview service/component tests and System Admin Playwright journey |
| 15–17, 19 engagement and insights | Implemented | `/teach` and `/app` messages, reports/export, leaderboard, challenges/detail | active-participant messaging, evidence-only reports/risk labels, opt-in ranking, challenge lifecycle and event-derived progress | `Conversation`, `ConversationParticipant`, `Message`, `Challenge`, `ChallengeParticipant`, `LearningEvent` | engagement schema, message/report/leaderboard/challenge service tests and `engagement-insights.spec.ts` |

## Release 2 gate evidence

- Unit/schema: 163 passing tests across database, AI, and web packages.
- Static quality: root lint passed.
- Production build: Next.js build passed and emitted all class/student routes.
- Browser: 29/29 Playwright journeys passed.
- Independent review: OpenCode DeepSeek V4 Pro and Claude CLI findings were verified; valid attempt-race, tenant-lifecycle, accessibility, and boundary-test gaps were resolved.

## Release 3 gate evidence

- Focused unit/component: 58/58 version, editor, assignment, assessment, delivery, attempt, and grading tests passed.
- Static quality: TypeScript and focused ESLint passed; production build emitted all 30 application pages including lesson/test detail/edit, assignments, grading, history, and completion routes.
- Browser: 3/3 new author-publish-assign-complete, immutable test-version, and grade-feedback journeys passed.
- Migration: an isolated SQLite copy preserved source counts across dry-run, apply, second apply, and final dry-run (`1` lesson, `1` test, `1` lesson assignment, `1` test assignment, `1` attempt), proving idempotence and zero source-row loss.
- Build operations: Turbo now forwards validated production environment variables, and the seed remains idempotent across class-code pepper rotation.

## Release 4 gate evidence

- Focused learner-loop tests cover persisted onboarding and placement, duplicate-safe answers, study-plan generation, SRS review, practice, provider fallback, consent-gated recordings, safe media validation, notifications, and source-derived progress.
- Test and lesson completion now create immutable `LearningEvent` evidence alongside practice, writing, and speaking completions.
- TypeScript and the production build passed with all learner routes emitted.

## Release 5 gate evidence

- Focused account/auth/admin tests cover token lifecycle, session rotation/revocation, reset invalidation, rate limits, data rights, tenant-scoped administration, audit history, and development delivery visibility.
- The seeded demo identities are verified, while newly registered identities receive single-use verification tokens through the local outbox adapter.
- TypeScript and the production build passed with account, recovery, and all admin routes emitted.
- Legacy signed cookies are no longer accepted; password changes and resets now invalidate every supported server-side session. Approved single-organization deletion requests can be completed with identity anonymization, access removal, token/session revocation, and audit evidence.

## Release 6 gate evidence

- Focused engagement tests: 13/13 message, report, leaderboard, and challenge tests passed; 29/29 attempt, lesson-evidence, and challenge regression tests passed.
- Browser: the engagement journey passed teacher-to-learner message/reply, report/export access, leaderboard access, challenge draft/publish/join, persisted-event progress, and mobile rendering.
- Production build passed and emitted all 58 application routes, including both teacher and learner engagement surfaces.
- Direct conversations use a canonical database-unique participant key with duplicate-race replay, and recent-accuracy risk uses only the latest seven-day test evidence.

## Final application gate evidence

- Root unit/component/schema: 288/288 tests passed (260 web, 19 database, 9 AI).
- Static quality: root lint passed with zero errors.
- Production: the Next.js build passed and emitted 58 application routes.
- Browser: 37/37 Playwright journeys passed against a fresh seed and isolated production server.
- Accessibility: 3/3 axe journeys passed with no serious or critical violations.
- Responsive review: teacher and learner surfaces passed at 1440px, 1024px, 390px, and 320px with zero horizontal overflow.
- Dependencies: `pnpm audit --prod` reported no known vulnerabilities.
- Product language: customer-facing navigation and concepts are class-first; only the canonicalizing legacy URL and its compatibility assertion retain the old term.

## System Admin perspective gate evidence

- Identity boundary: `User.platformRole = "system_admin"` is independent of class memberships; remediation check reports zero unresolved legacy admin memberships.
- Root unit/component/schema suites: 309/309 tests passed (278 web, 22 database, 9 AI).
- Static quality: TypeScript and root lint passed with zero errors.
- Production: the Next.js build passed and emitted 62 application routes.
- Browser: 39/39 Playwright journeys passed against a fresh seed and isolated production server.
- Accessibility and responsive review: admin, teacher, and student surfaces passed axe checks and manual screenshots at 1440px, 1024px, 390px, and 320px with zero horizontal overflow.
- Independent review: Claude CLI approved the final specification and implementation-plan closure after repository-verified revisions.

## Deliberate implementation adaptations

- Teacher notes are composed and reviewed directly on the scoped student detail page instead of adding a second notes-only route. This keeps learner context and access history visible during note entry.
- Roster sorting is server-side by name or recent join date. A page-local level sort was removed because it was misleading across cursor pages; a future level sort requires a persisted aggregate or a database-native global order.
