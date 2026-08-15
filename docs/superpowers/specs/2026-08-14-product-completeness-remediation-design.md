# LinguaLoop Product Completeness Remediation Design

**Date:** 2026-08-14
**Status:** Approved for implementation planning
**Scope:** Close the verified UI, UX-flow, and product-capability gaps between the current application and the 31-screen LinguaLoop product contract.

## 1. Evidence and review method

This design consolidates four evidence sources:

1. Direct source, schema, route, test, and browser inspection in the current working tree.
2. The intended behavior in `docs/design/01` through `docs/design/31`.
3. The route, data, and acceptance contracts in `docs/superpowers/specs/2026-08-07-project-spec.md` and `docs/superpowers/specs/2026-08-07-product-shell-gaps.md`.
4. Independent reviews from Claude CLI and OpenCode using `opencode/deepseek-v4-pro`.

Documentation is treated as intended behavior, never as evidence that a feature exists. Findings from external reviewers were checked against source before inclusion. Two reported gaps were rejected: role boundaries are enforced and covered by E2E tests, and global reduced-motion CSS already exists.

## 2. Current-state verdict

LinguaLoop currently has a secure role-scoped shell, useful content composers, a functioning learner test runner, and a reliable assessment-attempt service. It does not yet provide a complete classroom lifecycle. Teachers can create content but cannot manage the full author-edit-assign-review cycle; learners can view content and take tests but cannot join a real class, practice captured items, or understand their active classroom; administrators cannot operate the tenant.

Against the 31-screen contract:

- 5 screen families are reasonably functional: session capture, learner lesson index, learner lesson detail, item library, and learner test runner.
- 10 are partial: teacher dashboard, learner dashboard, progress, teacher students, notifications, lesson builder, test builder, levels, authentication, and account.
- 16 have no product route: teacher notes, study plan, practice modes, writing feedback, speaking feedback, onboarding, level-up, student detail, placement, messages, leaderboard, challenges, assignments, reports, language review, and join/workspace.

## 3. Product principles

1. **Complete journeys before decorative breadth.** A release is done only when its initiating action, intermediate states, success path, failure path, and recovery path work for every involved role.
2. **Explicit class context.** Every authorized workspace displays the active organization, class, and role. Multi-membership users choose rather than being silently routed by database ordering.
3. **Approval-first learner joins.** A learner entering a class code creates a pending request. A teacher accepts or rejects it. Teachers may add an existing learner by exact email or create a targeted invitation for a new email.
4. **Immutable assigned content.** Editing a published lesson or test creates a new draft version. Existing assignments and attempts remain bound to the version they received.
5. **Typed notification actions.** Every notification declares a validated kind, copy, destination, actor, and read state. A notification that cannot take the user somewhere useful should not be emitted.
6. **Server-authoritative workflow state.** Membership, assignment, content version, attempt, grading, practice, and progress state are decided server-side and scoped by organization and class.
7. **No demo facts in production UI.** Names, classes, exam targets, credentials, counts, and status messages come from scoped data or explicit empty states.
8. **Local-first operability.** Core workflows work without an AI key, email provider, remote fonts, or third-party storage.
9. **Accessible interaction by default.** Keyboard use, focus movement, live feedback, reduced motion, semantic dialogs, labeled icon controls, and narrow-screen behavior are acceptance criteria.
10. **Evidence before completion.** Unit, service, component, and E2E tests must prove each journey; route existence is not completion.

## 4. Consolidated findings

### 4.1 Shell, navigation, and visual system

- The header lacks a notification entry, unread count, user menu, quick account link, and logout.
- Active organization/class/role context is not visible to learners and is inconsistently visible to teachers.
- A multi-membership identity cannot select a specific class or organization; role-priority and membership-ID ordering choose silently.
- The sidebar profile card is not interactive and provides no workspace or account actions.
- Teacher navigation omits Students, Assignments, Grading, Reports, Messages, Leaderboard, and Challenges.
- Learner navigation omits Study Plan, Practice/Review, and Notifications.
- Material Symbols and application fonts depend on Google-hosted CSS. When unavailable, icon ligature names such as `dashboard` and `school` render as text.
- The mobile drawer lacks dialog semantics, focus trapping, escape handling, and focus restoration.
- Native `window.alert` and `window.confirm` are used instead of consistent inline feedback, toasts, and dialogs.
- Dynamic save/publish feedback is not consistently announced by an `aria-live` region.

### 4.2 Authentication, sessions, and account lifecycle

- Public registration creates only a learner and silently attaches it to seeded class code `MORNING24` when present.
- Registration reveals whether an email already exists even though login errors are generic.
- There is no email verification, forgot-password, reset-password, password-change, or account-security flow.
- The signed cookie has no server-side session record, revocation list, device list, or sign-out-everywhere capability.
- Teacher provisioning has no UI; accounts outside the seed require database or administrator intervention.
- A membershipless user reaches `/no-access` with only a logout action and no join/request path.
- Account settings omit active workspace/class information for learners, notification preferences, locale/timezone, data export, deletion request, and session controls.
- Demo credentials are always rendered by the login component instead of being gated to development.

### 4.3 Organization, class, membership, and join lifecycle

- No route creates or manages a class.
- No learner route previews a class code or sends/cancels a join request.
- No teacher route lists, approves, or rejects pending join requests.
- No teacher flow adds an existing learner by exact email or creates/resends/revokes a targeted invitation.
- `Membership` has no lifecycle status, join timestamp, inviter, suspension state, or removal audit.
- `ClassGroup.inviteCode` is a permanent plaintext code with no expiry, rotation, revocation, use limit, or attempt throttling.
- The schema has no join-request or invite entity.
- A class has no explicit primary-teacher contract, so “your teacher” is ambiguous when multiple teaching memberships exist.
- There is no workspace chooser for identities with multiple memberships.
- Class name, organization, term, teacher, role, and membership status are not presented as one understandable account concept.

### 4.4 Teacher roster and student management

- “Student roster” is an unexplained table embedded in the dashboard rather than a student-management surface.
- There is no server-side search, status filter, sort, pagination, or class chooser.
- There are no pending-request, invitation, inactive, suspended, or removed states.
- Rows cannot open a learner profile, assign content, add a note, set a level, message, or remove a learner.
- There is no `/teach/students/[studentId]` view for progress, attempts, learning items, assignments, activity, or privacy-aware detail.
- There is no teacher-note model or history.
- Teacher-set CEFR overrides have no creation/update/reset UI even though the data model supports them.
- The class default level and invite code are displayed as static settings with no management action.
- Learner privacy is respected in the current summary, but every future detail query must preserve the same visibility contract.

### 4.5 Lesson lifecycle

- Lessons can be created but cards and dashboard rows cannot be opened by teachers.
- There is no edit, duplicate, archive, delete, unpublish, restore, or version-history flow.
- The success message says a draft can be published “from here anytime,” but no route reloads that draft.
- Builder state is client-only; refresh or navigation loses unsaved work.
- Added lesson items can only be removed, not edited or reordered.
- Resource titles cannot be edited, URLs are not validated as URLs, and the audio preview action has no behavior.
- Publishing always targets the active class; there is no recipient, availability, or due-date step.
- Published lessons and assignments do not use immutable content versions.
- Learner lesson discovery queries published `Lesson` rows by class and largely bypasses `LessonAssignment`, so learner-specific targets, availability, and due dates cannot govern visibility.
- `LessonAssignment.status` is never advanced by a learner completion action.
- Lesson notification copy hardcodes the seeded teacher name and has no destination link.
- Rejected `createLessonAction` promises leave the builder pending because publish lacks `try/catch/finally`.

### 4.6 Test, assignment, and grading lifecycle

- Tests can be created but cannot be opened, edited, duplicated, archived, deleted, unpublished, or saved as resumable drafts.
- The schema exposes shuffle, attempts, due dates, learner targeting, and lesson attachment, but the builder exposes none of those controls.
- Tests always publish and assign to the whole active class.
- Question order cannot be changed and an existing question cannot be duplicated.
- Listening questions have no media/transcript workflow; writing questions accept only a one-line rubric field.
- Published tests and assignments do not use immutable test versions.
- Objective scoring works, but pending manual answers have no teacher grading queue.
- Teachers cannot view attempts, answers, expired submissions, grading status, feedback, or per-skill results.
- Learners cannot see a durable test-history/result detail after leaving the submitted runner.
- Assignment management has no dedicated route, status filters, availability editing, due-date editing, recipient management, or completion analytics.

### 4.7 Learner learning loop

- Captured `LearningItem` records appear as a static review-queue list with no click target.
- There is no practice player, SRS schedule, practice attempt, rating, mastery history, or next-review date.
- `LearningItem.status` can be created as `new` but is never progressed through learning and mastered by practice.
- There is no study plan, aspect/lesson/skill review mode, writing practice, speaking recording, AI/fallback feedback, or celebration flow.
- There is no onboarding, preference capture, consent explanation, or placement assessment.
- Progress is primarily test/override oriented and is not connected to a real practice history.
- Home hardcodes `IELTS 6.5` instead of the signed-in learner’s target data.
- Empty lesson copy hardcodes `Nancy` instead of resolving the active class instructor.
- A learner cannot see the active class, teacher, membership status, or request another class from Account.
- Lesson resources render as text rows and are not actionable links.
- DB JSON is parsed directly in render paths without a validated decoding boundary.

### 4.8 Notifications and communication

- Only the learner home reads notifications, limited to four records.
- There is no inbox route, unread badge, date grouping, filter, mark-one-read, mark-all-read, or preference control.
- Teachers receive no visible notification for join requests, submissions, completion, or grading needs.
- Notification payloads are untyped JSON and lack a required `href`, title/body contract, entity reference, or actor metadata.
- Notification generation is duplicated inside feature actions rather than centralized after successful transactions.
- There is no conversation/message model or teacher-learner messaging flow.

### 4.9 Progress, reports, and engagement

- There is no teacher report route, class trend, engagement heatmap, at-risk explanation, export, or drill-down.
- There is no leaderboard even though `leaderboardVisible` exists; settings always submit it as false and never expose the control.
- There is no challenge model or lifecycle.
- There is no learner XP/streak/badge event model or level-up experience.
- Progress provenance is only partially explained and lacks activity-derived metrics.
- Admin cannot inspect AI usage logs even though `AiJobLog` is written.

### 4.10 Administrator and operational readiness

- The admin route contains statistics and explicit “Coming soon” cards rather than operational tools.
- There is no organization, class, user, role, membership, invitation, suspension, or recovery management.
- There is no audit-log model or viewer.
- There is no request-based account deletion queue or data-export operation.
- There is no rate-limit persistence/adapter for credential, join-code, or recovery attempts.
- There is no support-safe way to recover a locked-out account or correct an accidental membership.
- There is no local email-outbox adapter for invitations and recovery links.

### 4.11 Quality and test coverage

- Auth/tenant boundaries and assessment integrity now have meaningful service and E2E coverage.
- Shell actions, workspace selection, class join/approval, invitation, roster search, student detail, lesson edit/versioning, assignment management, grading, practice, notification read state, recovery, and admin operations have no tests because their workflows do not exist.
- LessonBuilder, TestBuilder, Item Library, Levels, Session Capture, Student Home, account forms, and Shell have sparse or no component-level interaction coverage.
- Accessibility automation is absent from critical browser journeys.
- No requirements matrix maps each mockup to route, service, persistence, and test evidence.
- Demo-state E2E coverage must be augmented with cold-start, multi-class, multi-organization, pending, rejected, expired, empty, and recovery scenarios.

## 5. Target architecture

### 5.1 Identity and active workspace

Authentication resolves a database-backed session, not a role stored on `User`. The session holds `userId`, active `membershipId`, expiry, and revocation metadata. `requireRole` resolves role, organization, and class from that active membership. Login with one active membership enters it; login with several goes to `/workspaces`; changing workspace rotates the session and revalidates authorization.

### 5.2 Class membership state machine

```text
Learner code entry -> class preview -> pending join request
pending -> approved -> active membership
pending -> rejected
pending -> cancelled by learner

Teacher exact-email add -> active membership when an eligible account exists
Teacher email invite -> active invite -> accepted -> active membership
active invite -> expired or revoked

active membership -> suspended -> active
active membership -> removed
```

`ClassJoinRequest` records learner-initiated approval. `ClassInvite` records teacher-initiated invitations with hashed tokens, optional email targeting, expiry, use limit, and revocation. `Membership` records status and history metadata. A class has an explicit primary instructor used for previews and learner-facing attribution while still allowing additional teacher memberships.

### 5.3 Content roots and immutable versions

`Lesson` and `Test` become stable author-owned roots. Editable content lives in numbered version records. A root has one current draft and one latest published version. Publishing validates and seals a version. Editing a published root clones the latest version into a new draft. Assignments reference a sealed version ID. Learner reads and attempts never follow the mutable “latest” pointer.

### 5.4 Assignments and completion

Lesson and test assignments use one shared policy vocabulary: class or learner target, availability start, due date, status, attempts policy where relevant, and sealed content version. A learner completion event updates only the learner-targeted delivery record; class-wide assignment status is derived from recipient delivery rows rather than overwritten globally.

### 5.5 Notifications

A centralized notification service accepts a discriminated union such as `class_join_requested`, `class_join_approved`, `lesson_assigned`, `test_submitted`, or `grading_completed`. Each kind produces validated copy and an internal destination. Records are created in the same transaction as the triggering domain change when possible. The inbox and header query the same scoped read model.

### 5.6 Practice and progress

`LearningItem` remains the canonical content. `ReviewCard` stores scheduling state and `PracticeAttempt` stores immutable interaction evidence. Deterministic scheduling works without AI. Progress snapshots are derived from tests, practice attempts, teacher overrides, and placement evidence; they never accept client-calculated totals.

### 5.7 Operational adapters

Email uses an interface with a development outbox implementation. Rate limiting uses an interface with a local database implementation. AI, media, and email failures never prevent core class, content, practice, or account workflows from returning a recoverable state.

## 6. Target route map

### Shared/authenticated

- `/workspaces`
- `/notifications`
- `/account`
- `/account/security`
- `/account/data`

### Authentication and joining

- `/login`
- `/register`
- `/verify-email`
- `/forgot-password`
- `/reset-password/[token]`
- `/invite/[token]`
- `/join`
- `/join/[code]`

### Learner

- `/app`
- `/app/class`
- `/app/onboarding`
- `/app/placement`
- `/app/study-plan`
- `/app/lessons`
- `/app/lessons/[lessonId]`
- `/app/review`
- `/app/practice/[cardId]`
- `/app/practice/writing/[attemptId]`
- `/app/practice/speaking/[attemptId]`
- `/app/tests/[assignmentId]`
- `/app/tests/history/[attemptId]`
- `/app/progress`
- `/app/celebrations/[eventId]`

### Teacher

- `/teach`
- `/teach/classes`
- `/teach/classes/[classId]`
- `/teach/students`
- `/teach/students/[studentId]`
- `/teach/students/[studentId]/notes`
- `/teach/items`
- `/teach/lessons`
- `/teach/lessons/new`
- `/teach/lessons/[lessonId]`
- `/teach/lessons/[lessonId]/edit`
- `/teach/tests`
- `/teach/tests/new`
- `/teach/tests/[testId]`
- `/teach/tests/[testId]/edit`
- `/teach/assignments`
- `/teach/grading`
- `/teach/grading/[attemptId]`
- `/teach/levels`
- `/teach/reports`
- `/teach/messages`
- `/teach/messages/[conversationId]`
- `/teach/leaderboard`
- `/teach/challenges`
- `/teach/challenges/[challengeId]`

### Administrator

- `/admin`
- `/admin/organizations`
- `/admin/classes`
- `/admin/users`
- `/admin/invitations`
- `/admin/account-requests`
- `/admin/audit`
- `/admin/ai-usage`

## 7. Error, empty, and recovery contracts

Every mutation returns a typed result with a stable code and user-safe message. Client components clear pending state in `finally`, preserve editable input after recoverable errors, and provide retry without reloading. Destructive actions use an accessible dialog. Empty states explain the concept, state why it is empty, and expose the next authorized action. Unauthorized access redirects to a role-aware recovery route; it never exposes tenant existence.

Join, invite, reset, and verification flows handle valid, invalid, expired, revoked, exhausted, already-used, wrong-email, already-member, repeated-submit, and concurrent-submit states idempotently.

## 8. Accessibility and responsive contract

- Replace network icon fonts with local SVG React components.
- All icon-only controls have accessible names and 44-by-44-pixel touch targets.
- Drawers and dialogs trap focus, close on Escape, restore focus, and expose `role="dialog"` plus `aria-modal="true"`.
- Save, validation, upload, notification, and grading feedback uses live regions.
- Tables provide a card/list presentation on narrow screens when horizontal scrolling would hide actions.
- Search and filters are labeled, URL-addressable, keyboard-operable, and preserve state on navigation.
- Motion respects the existing reduced-motion media query; celebrations have a no-motion presentation.
- Critical journeys pass automated accessibility scans with no serious or critical violations.

## 9. Release decomposition

### Release 1: Shell and class membership

Deliver explicit active workspace, local icons, header actions, notification entry, class creation, approval-first join requests, teacher add/invite, request approval, and understandable class/account context.

### Release 2: Teacher student management

Deliver searchable roster, pending/invited/active status views, privacy-aware student detail, teacher notes, CEFR overrides, learner removal/suspension, and classroom activity history.

### Release 3: Versioned content, assignments, and grading

Deliver lesson/test detail and edit routes, immutable versions, draft recovery, item/question editing and order, recipients, availability/due dates, learner delivery state, attempt history, and manual grading.

### Release 4: Learner loop and notifications

Deliver onboarding, placement, study plan, SRS review/practice, writing/speaking feedback with deterministic fallback, learner test history, notification inbox, and progress derived from real evidence.

### Release 5: Account and administration

Deliver verification/recovery/security, database-backed revocable sessions, account data rights, workspace management, organization/class/user administration, invitation support, audit logging, AI usage, and a development email outbox.

### Release 6: Engagement and insights

Deliver messages, reports, at-risk explanations, leaderboard privacy, challenges, streaks, XP, badges, and accessible level-up experiences.

## 10. Global quality gates

Each release must pass:

1. Focused TDD suites for new policies and services.
2. Component tests for every new interactive state.
3. Tenant/role/privacy matrices for every server query and mutation.
4. Desktop and mobile E2E journeys covering success, empty, rejected, expired, duplicate, and recovery states.
5. ESLint, TypeScript production build, unit tests, and production dependency audit.
6. Automated accessibility checks for the release’s critical browser journeys.
7. A requirements-matrix update linking every affected mockup to route, service, persistence, and test evidence.
8. Independent code review with no unresolved Critical or Important finding.

## 11. Implementation plans

This design is implemented by six separate plans:

1. `docs/superpowers/plans/2026-08-14-shell-class-membership-remediation.md`
2. `docs/superpowers/plans/2026-08-14-teacher-student-management-remediation.md`
3. `docs/superpowers/plans/2026-08-14-content-assignment-grading-remediation.md`
4. `docs/superpowers/plans/2026-08-14-learner-loop-notifications-remediation.md`
5. `docs/superpowers/plans/2026-08-14-account-admin-operations-remediation.md`
6. `docs/superpowers/plans/2026-08-14-engagement-insights-remediation.md`

The plans are executed in this order. Each plan consumes only interfaces produced by an earlier plan and ends with a deployable, independently testable product increment.
