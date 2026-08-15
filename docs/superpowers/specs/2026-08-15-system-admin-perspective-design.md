# LinguaLoop System Admin Perspective Design

**Date:** 2026-08-15
**Status:** Approved direction; Claude CLI review passed after revisions; pending final user review
**Scope:** A true system-wide administrator perspective alongside the existing teacher and student perspectives.

## 1. Objective

LinguaLoop must expose three clear and independent product perspectives:

1. **System Admin** operates the whole LinguaLoop installation.
2. **Teacher** manages assigned classes and their students.
3. **Student** learns inside joined classes.

The System Admin is not a special class member and does not need a fake current class. It can see every school, class, teacher, student, and membership relationship while remaining unable to silently enter another user's authenticated session.

## 2. Current gap and root cause

The current product exposes only Teacher and Student on the local login screen. Although the seed creates `admin@lingualoop.dev`, that identity receives an `admin` membership in the seeded class.

This creates four structural problems:

- The shared shell treats `admin` like a teacher and displays a current class.
- `requireRole("admin")` requires an active class membership.
- Most `/admin` queries are restricted to the active membership's organization.
- AI usage uses a development-only email comparison as a system-admin exception.

Adding an Admin line to the login panel alone would improve discoverability but would preserve the wrong authorization model. The role boundary must be corrected at its source.

## 3. Approaches considered

### 3.1 Recommended: identity-level platform role

Add an explicit platform role to `User`, separate from class memberships. A System Admin session can have no active membership and is authorized through `requireSystemAdmin()`.

This is the smallest model that truthfully represents the product. It preserves the existing class-membership boundary for teachers and students and removes the need for fake classes, special email checks, or cross-school membership records.

### 3.2 Reuse the existing class `admin` membership

This would require an Admin to select a class before seeing system data, and authorization would continue to mix class and platform scope. It is rejected because it caused the current gap and makes cross-school access ambiguous.

### 3.3 General-purpose RBAC tables

A full role, permission, and assignment subsystem would support future custom roles. It is rejected for this release because LinguaLoop currently needs one global role and two class roles. The added administration and migration complexity would not improve the immediate experience.

## 4. Role and session model

### 4.1 Persistent roles

Add `platformRole` to `User` as a nullable string with one accepted value in this release: `system_admin`.

Class memberships remain the source of truth for `learner` and `teacher`. New class membership controls no longer offer `admin` as a role. The application types become explicit:

```ts
type ClassRole = "learner" | "teacher";
type PlatformRole = "system_admin";
```

The database remains forward-compatible by validating platform-role values in the service boundary. A general permission editor is deliberately out of scope.

The existing `User.role` column is legacy data and is not an authorization source. This release removes every explicit application and seed write to that column and adds a contract test preventing it from being read for routing or authorization. The physical non-null column and its database default remain temporarily to keep the current SQLite `db push` rollout non-destructive; automatically populated values are inert. Physical removal belongs to a later database-migration cleanup. Existing values such as `role = "admin"` grant no authority.

Legacy class memberships whose stored role is `admin` must not become silently inert. The application narrows the class-role type only after the remediation check described in section 8 confirms that no unresolved class-admin memberships remain.

### 4.2 Session contracts

`SessionUser` gains `platformRole`. Class-scoped fields remain nullable until a class membership is selected.

Two authorization contracts are kept separate:

- `requireClassRole("teacher" | "learner")` returns a class-scoped identity with school, class, and membership identifiers.
- `requireSystemAdmin()` returns a system-scoped identity and never derives authority from a class membership, email address, environment, or URL.

The platform role is loaded from the database whenever the opaque session is resolved, so revoking the role removes access without requiring the cookie to expire.

### 4.3 Sign-in routing

```text
Sign in
  -> system_admin: /admin
  -> one active class membership: teacher or student home
  -> multiple active class memberships: /choose-class
  -> no platform role and no active membership: /join
```

A System Admin session uses `activeMembershipId = null`. If a future System Admin also has class memberships, the account menu exposes an explicit perspective switch; entering a class perspective rotates only the active membership and never removes the platform role.

## 5. System Admin information architecture

The System Admin uses a dedicated shell. It does not reuse the teacher navigation and does not display a current-class card.

Primary navigation:

1. **Overview** — system health and actionable counts.
2. **Schools** — every school and its classes, teachers, and students.
3. **Classes** — global class search, ownership, enrollment, and status.
4. **People** — all identities, roles, status, and relationships.
5. **Access** — pending join requests, invitations, suspended memberships, and account requests.
6. **Operations** — audit trail, AI usage, development outbox, and system-level maintenance.

Notifications, Account, and Log out stay in the header. The identity label is **System Admin**, not a class role.

## 6. Core screens and journeys

### 6.1 Login

The development-only demo panel lists three accounts:

- System Admin: `admin@lingualoop.dev`
- Teacher: `nancy@lingualoop.dev`
- Student: `ahmed@lingualoop.dev`

Passwords remain visible only outside production. The System Admin account is omitted entirely in production login copy, like the existing demo accounts.

### 6.2 Overview

The dashboard answers “what exists and what needs attention?” without exposing private learner content.

- Total schools, classes, teachers, and students.
- Pending join requests and account requests.
- Active, suspended, and removed memberships.
- Classes without a teacher and users without active access.
- Recent safe audit events.
- AI job count, cost, failure rate, and latency without prompts or learner answers.

Every count links to the filtered owning screen.

### 6.3 Schools and classes

The Schools screen lists every organization with class, teacher, and student counts. A school detail page shows its classes and people.

The Classes screen supports search and school/status filters. A class detail page clearly shows:

- School, term, level, and primary teacher.
- All teacher memberships.
- All student memberships with status.
- Pending join requests and invitations.
- Counts of lessons, tests, and assignments without exposing answers or private submissions.

System Admin can create a school or class, assign a teacher, and correct memberships. Every mutation validates the target identifiers and writes an audit event.

### 6.4 People and relationships

The People screen searches the entire system by name or email and filters by Teacher, Student, access state, school, or class.

A teacher detail shows assigned classes and the students connected through each class. A student detail shows joined classes and the teacher or teachers responsible for each class. The relationship is always presented as:

```text
Teacher -> Class -> Student
```

A dedicated Relationships view provides the same mapping as a searchable table for support and data-quality work. LinguaLoop does not create a direct global teacher-to-student link; the class membership remains the authoritative relationship.

### 6.5 Read-only role preview

System Admin can open **View as Teacher** or **View as Student** from a person or class detail page. Preview routes remain inside `/admin/preview/*` and use read-only view models.

- A persistent banner identifies the previewed user, role, school, and class.
- No user session is impersonated and no active membership is written.
- Mutation controls are absent rather than merely disabled.
- Exiting preview returns to the originating admin record.
- Opening a preview writes a safe audit event.

Private messages, teacher notes, recordings, answer keys, and learner-submitted content are excluded from preview unless a later privacy specification explicitly authorizes them.

Preview data uses an explicit projection boundary:

- A System Admin-only repository loads the authorized cross-school records needed for the selected user and class.
- Pure calculators and view-model builders are extracted from teacher or student services when their domain logic must be shared.
- Existing teacher and student services continue to enforce their normal class predicates and may call the shared pure builders; preview never calls those scoped services with an override flag.
- Preview routes render dedicated read-only components or existing presentational components with mutation controls omitted by their typed input contract.
- Preview never mounts teacher/student layouts, imports their server actions, rotates the session, or writes an active membership.

This prevents duplicated progress algorithms without introducing an admin bypass into class-scoped repositories.

## 7. Authorization and privacy boundaries

- Every `/admin` page and server action calls `requireSystemAdmin()`.
- System Admin authority comes only from `User.platformRole`.
- Email-address checks and environment-based authorization are removed.
- Teacher and student services keep their existing class and school predicates.
- Global admin queries live in a separate repository boundary and do not weaken class-scoped repositories.
- The existing `AdminScope.systemAdmin` flag is removed. System Admin repositories accept a `SystemAdminSessionUser` produced only by `requireSystemAdmin()`; organization-scoped repositories never accept a Boolean bypass flag.
- Mutations re-fetch target records and relationships server-side; client-supplied school or class identifiers are never trusted as authorization evidence.
- System Admin cannot grant or revoke the system role through the first-release UI.
- System Admin cannot delete or suspend its own identity through normal administration actions.
- Audit metadata excludes passwords, tokens, prompts, answers, recordings, messages, and private notes.

## 8. Data migration and seed behavior

This repository currently uses Prisma `db push` with SQLite and has no Prisma migrations directory. This release does not pretend otherwise or silently introduce a second migration workflow.

1. Add nullable `User.platformRole` and an index through the existing `db:push` workflow while retaining the inert legacy `User.role` column.
2. Set the development seed identity `admin@lingualoop.dev` to `system_admin`.
3. Remove the seeded System Admin's fake class membership idempotently.
4. Stop writing `User.role` and stop creating new `admin` class memberships.
5. Add an idempotent `remediate-system-admin` script with `--check` and `--apply` modes. It lists every legacy class-admin membership without changing it by default.
6. In `--apply`, only the known development seed membership is removed automatically. Every other legacy record requires an explicit operator mapping to Teacher or an explicitly approved platform-role assignment; no email convention grants authority.
7. Make the release check fail while unresolved legacy class-admin memberships remain. Narrow `ClassRole` only after the check passes, preventing users from being silently routed to `/join`.
8. Run the seed and remediation twice in verification to prove idempotence and stable record counts.

Production bootstrap remains an explicit documented operational database step. Adopting `prisma migrate` may be planned separately; it is not required for this class-first System Admin correction.

## 9. Error and recovery behavior

- A non-admin visiting `/admin` receives the existing no-access experience without revealing system counts.
- A revoked System Admin loses access on the next authenticated request.
- A missing school, class, user, or membership returns a neutral not-found state.
- Failed mutations preserve filters and display a clear recoverable status.
- Duplicate relationship changes are idempotent.
- Account-deletion approval and completion reject any identity whose `platformRole` is `system_admin`; the System Admin must first be changed through the separately controlled operational bootstrap process.
- The last known System Admin cannot be removed by application UI in this release.
- Preview failures return to the originating record and never fall through into a real teacher or student session.

## 10. Implementation boundaries

Expected areas of change:

- Prisma schema, seed, existing `db push` workflow, and idempotent remediation script.
- Shared role and session types.
- Authentication resolution, login routing, and authorization guards.
- Development demo-account list.
- Dedicated System Admin shell and `/admin` route family.
- Global admin repositories, actions, and audit helpers.
- Read-only preview view models and routes.
- Unit, schema, component, authorization, E2E, accessibility, and visual tests.

Teacher and student feature behavior stays class-first. This work must not redesign lesson authoring, assessment, messaging, or practice flows.

## 11. Verification strategy

### Unit and schema

- Platform role is independent of memberships.
- Legacy `User.role` values are never read for routing or authorization, and application or seed code never writes the field explicitly; its retained database default is inert.
- Login prioritizes System Admin and creates a session with no active membership.
- `requireSystemAdmin()` rejects class administrators, teachers, students, and role-revoked sessions.
- Class authorization never accepts `platformRole` as a substitute for a selected class membership.
- Global queries include all schools while scoped queries remain isolated.
- Every admin mutation emits a safe audit event.
- Preview view models expose no forbidden private fields or mutation actions.
- Demo credentials are present only outside production.
- Account deletion refuses System Admin identities.
- The obsolete `AdminScope.systemAdmin` Boolean path no longer exists.

### Browser

- The login page displays all three development perspectives.
- System Admin lands on the dedicated Overview without selecting a class.
- System Admin can inspect schools, classes, teachers, students, and their class-mediated relationships.
- Teacher and Student still land in their existing perspectives and cannot access `/admin`.
- Existing E2E expectations that a class Admin can enter `/teach` or see teacher navigation are removed or inverted; System Admin must remain outside teacher routes unless it deliberately enters a separately authorized class perspective.
- A System Admin with no selected Teacher or Student membership receives `/no-access` from both `/teach` and `/app`; the existing learner-route denial remains valid and a matching teacher-route denial replaces the old teacher-access assertion.
- Read-only previews cannot perform mutations and exit safely.
- Responsive navigation works at 1440px, 1024px, 390px, and 320px.
- Key admin routes have no serious or critical accessibility violations.

### Release gates

- Root lint, unit/schema/component tests, production build, Playwright, accessibility, and visual review all pass.
- A residual search finds no email-based or environment-based System Admin authorization.
- The schema rollout, seed, and remediation script are idempotent; the release gate reports and rejects unresolved legacy class-admin memberships without granting authority.

## 12. Acceptance criteria

- The local login screen visibly offers System Admin, Teacher, and Student.
- `admin@lingualoop.dev` enters `/admin` without a class membership.
- The System Admin shell never says Teacher portal or Current class.
- System Admin sees global totals and records across every school.
- System Admin can trace every teacher–student relationship through a class.
- System Admin can safely correct school, class, teacher, student, and membership records with audit evidence.
- System Admin can preview teacher and student perspectives without impersonation or mutation access.
- Teachers and students retain strict class-scoped access and cannot infer cross-school records.
- No production authorization depends on a hard-coded email address.
- Legacy `User.role` and class `admin` values cannot authorize a request, and no unresolved class-admin membership is allowed through the release gate.
