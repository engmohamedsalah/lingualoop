# Simple Class-First UX Remediation Implementation Plan

> **Execution note:** Follow the Superpowers test-driven development workflow task by task. Do not commit, push, or open a pull request unless the user explicitly asks.

**Goal:** Remove the user-facing workspace concept and make LinguaLoop a simple class-first product with short role-based navigation, understandable membership flows, reliable content authoring, and consistent accessible UI.

**Architecture:** Preserve the active membership as the authorization boundary. Rename concepts that leak into application contracts, replace `/workspaces` with `/choose-class`, group many existing routes behind six or fewer goal-based navigation sections, and improve the existing class, student, lesson, test, dashboard, and notification surfaces without rewriting their domain services.

**Stack:** Next.js 15, React 19, TypeScript, Prisma, Tailwind CSS, Vitest and Testing Library, Playwright, pnpm/Turbo.

**Design source:** `docs/superpowers/specs/2026-08-15-simple-class-first-ux-remediation-design.md`

## Safety constraints

- Preserve all existing uncommitted work in the dirty working tree.
- Keep membership, organization, class, role, tenant, and privacy checks intact.
- Do not change pnpm `workspace:*` dependency references.
- Do not perform a destructive database reset. Apply additive schema changes through the project’s existing Prisma workflow.
- No implementation slice is complete until its focused tests and affected role/tenant E2E journeys pass.

## Task 0: Reconcile the dirty master before editing

**Files:**

- Create: `docs/reviews/implementation/2026-08-15-class-first-preflight.md`

**Steps:**

1. Record `git status --short`, `git diff --stat`, and the existing untracked-file inventory in the preflight document.
2. For every plan-owned file that is already modified, read its current diff and current full contents before applying a patch. Record whether the existing change is preserved, extended, or superseded and why.
3. Do not stash, reset, checkout, replace whole files, or discard any existing change.
4. After each task, run `git diff --check`, inspect the focused diff, and confirm no unrelated file changed.
5. Re-read a target immediately before editing if another process or tool may have changed it.

This is an evidence checkpoint, not a new branch or commit. The user explicitly requested implementation directly on master.

## Task 1: Establish the terminology contract

**Files:**

- Modify: `apps/web/src/components/source-safety.test.ts`
- Create: `apps/web/src/lib/user-facing-terminology.test.ts`
- Create: `apps/web/src/lib/user-facing-terminology-allowlist.ts`
- Modify: `docs/reviews/implementation/requirements-matrix.md`

**Red:** Unit-test the terminology scanner with a fixture containing forbidden visible copy and prove it fails. Then scan user-facing TSX, notification copy, errors, E2E labels, and development email templates while excluding package manifests. Generate an explicit exact-path-and-line migration allowlist for the existing findings and add a matrix row defining the class-first terminology boundary.

**Verify red:**

```powershell
pnpm --filter @lingualoop/web exec vitest run src/lib/user-facing-terminology.test.ts
```

Expected first run: fixture failure proving the guard works. After implementing the scanner and audited baseline allowlist: pass.

**Green:** The repository test stays green throughout the migration while rejecting any new occurrence not present in the exact allowlist. Each subsequent task removes resolved entries from the allowlist and re-runs the test. Task 12 reduces the allowlist to the transport-only compatibility redirect, with no visible copy exceptions.

## Task 2: Rename the active context from workspace to class membership

**Files:**

- Modify: `packages/types/src/index.ts`
- Create: `apps/web/src/features/class-context/service.ts`
- Create: `apps/web/src/features/class-context/service.test.ts`
- Create: `apps/web/src/features/class-context/actions.ts`
- Modify: `apps/web/src/lib/auth.ts`
- Modify: `apps/web/src/lib/auth/session-service.ts`
- Modify: `apps/web/src/lib/auth/session-service.test.ts`
- Modify: `apps/web/src/features/auth/actions.ts`
- Modify: `apps/web/src/features/auth/actions.test.ts`
- Modify: `apps/web/src/app/page.tsx`
- Modify: `apps/web/src/app/(auth)/login/page.tsx`
- Modify: `apps/web/src/app/(auth)/register/page.tsx`
- Delete after import migration: `apps/web/src/features/workspaces/actions.ts`
- Delete after import migration: `apps/web/src/features/workspaces/service.ts`
- Delete after test migration: `apps/web/src/features/workspaces/service.test.ts`

**Red:** Port existing service/session tests to the names `ClassMembershipSummary`, `membershipCount`, `listClassMemberships`, `selectClassMembership`, `roleDestination`, and `rotateSessionMembership`. Add cases for one membership, several memberships, inactive membership, cross-user membership, recognized role, and no membership.

**Green:** Rename the application contract without changing behavior. `SessionUser` continues to contain active membership, class, school, and role IDs. Replace `workspace_unavailable` with `membership_unavailable`. Keep database and session authorization logic membership-scoped.

Before deleting the old feature files, run `rg -n "features/workspaces|listWorkspaces|selectWorkspace|rotateSessionWorkspace|workspaceDestination|workspaceCount" apps/web packages/types` and migrate every import and reference. Delete the old files only after this search is empty outside the explicit `/workspaces` compatibility route.

**Verify:**

```powershell
pnpm --filter @lingualoop/web test -- src/features/class-context/service.test.ts src/lib/auth/session-service.test.ts src/features/auth/actions.test.ts
pnpm --filter @lingualoop/web lint
```

## Task 3: Replace the workspace chooser with Choose a class

**Files:**

- Create: `apps/web/src/app/choose-class/page.tsx`
- Delete: `apps/web/src/app/workspaces/page.tsx`
- Modify: the existing `apps/web/next.config.*` file, or create the project-standard Next configuration if absent, to add a permanent server redirect from `/workspaces` to `/choose-class`
- Modify: `apps/web/src/app/no-access/page.tsx`
- Modify: `apps/web/src/app/join/page.tsx`
- Modify: `apps/web/src/app/join/[code]/page.tsx`
- Modify: `apps/web/src/app/account/layout.tsx`
- Modify: `apps/web/src/app/notifications/page.tsx`
- Modify: `apps/web/src/features/classes/actions.ts`
- Modify: `apps/web/src/features/notifications/service.ts`
- Modify: `apps/web/e2e/helpers.ts`
- Modify: `apps/web/e2e/auth.spec.ts`
- Modify: `apps/web/e2e/class-membership.spec.ts`

**Red:** Add E2E cases proving that no active membership enters `/join`, one membership enters the role home, several memberships open `/choose-class`, chooser cards expose class, school, and role, entries group correctly across multiple schools, a selection changes active membership, and `/workspaces` safely redirects without exposing old copy. Add a legacy-notification case that follows a stored `/workspaces` destination and reaches the compatible class chooser safely.

**Green:** Build the new chooser and update every auth, join, notification, account, and error destination. Use “Continue learning,” “Manage class,” or “Open administration” according to role. Group cards by school when more than one school exists. The old URL exists only as a transport compatibility redirect: it renders no page or copy, immediately replaces the browser URL with `/choose-class`, and remains allowlisted only to keep old bookmarks and stored notification links safe.

**Verify:**

```powershell
pnpm --filter @lingualoop/web test -- src/features/class-context/service.test.ts src/features/notifications/service.test.ts
pnpm --filter @lingualoop/web e2e -- auth.spec.ts class-membership.spec.ts
```

## Task 4: Simplify the authenticated shell and navigation

**Files:**

- Modify: `apps/web/src/components/shell.tsx`
- Modify: `apps/web/src/components/shell.test.tsx`
- Create: `apps/web/src/components/section-navigation.tsx`
- Create: `apps/web/src/components/section-navigation.test.tsx`
- Modify: `apps/web/src/app/app/layout.tsx`
- Modify: `apps/web/src/app/teach/layout.tsx`
- Modify: `apps/web/src/app/admin/layout.tsx`
- Modify: `apps/web/src/app/account/layout.tsx`
- Modify: `apps/web/src/app/notifications/page.tsx`
- Modify: `apps/web/e2e/student.spec.ts`
- Modify: `apps/web/e2e/teacher.spec.ts`

**Red:** Add component tests for at most five learner and six teacher primary destinations, grouped active-state matching, current-class labeling, notifications, account, log out, class/role switching, focus management, Escape, and scroll-safe mobile/desktop navigation.

**Green:** Implement goal-based navigation groups:

- Learner: Home, Learn, My class, Progress, Messages.
- Teacher: Home, Class, Content, Assignments, Insights, Messages.

Render section-level destinations only when their group is active. Move Account, Admin, notifications, role switch, class switch, and Log out to header/account controls. Make the desktop sidebar and mobile drawer independently scrollable. Add the required compact mobile bar with Home, Class, two role-specific high-frequency destinations, and More. At 320 CSS pixels, labels may shorten but must retain accessible names. Component and E2E coverage must prove focus trapping, Escape and focus restoration, background scroll lock, and 44 by 44 pixel touch targets for the drawer and bottom navigation.

**Verify:**

```powershell
pnpm --filter @lingualoop/web test -- src/components/shell.test.tsx src/components/section-navigation.test.tsx
pnpm --filter @lingualoop/web e2e -- student.spec.ts teacher.spec.ts
```

## Task 5: Make class membership obvious to learners

**Files:**

- Modify: `apps/web/src/app/app/class/page.tsx`
- Modify: `apps/web/src/app/app/page.tsx`
- Modify: `apps/web/src/features/student/home.tsx`
- Modify: `apps/web/src/app/account/page.tsx`
- Create: `apps/web/src/features/account/class-memberships.test.tsx`
- Create: `apps/web/src/features/classes/learner-class-summary.tsx`
- Create: `apps/web/src/features/classes/learner-class-summary.test.tsx`
- Modify: `apps/web/e2e/class-membership.spec.ts`
- Modify: `apps/web/e2e/student.spec.ts`

**Red:** Cover active, pending, rejected, cancelled, no-class, and multiple-membership presentations. Assert that active class, teacher, school, term, role, and membership status are understandable and that the primary actions are Message teacher, View lessons, and Join or request another class. Prove that requesting another class preserves the learner’s current active membership until a deliberate class selection. Cover Account’s class-and-role list and the absence of workspace language.

**Green:** Replace the metadata-only My Class page with the designed class summary. Explain pending approval and make cancel/retry actions explicit. Replace Account’s workspace explanation with a class-and-role list. Ensure a new request does not silently remove current access.

**Verify:**

```powershell
pnpm --filter @lingualoop/web test -- src/features/classes/learner-class-summary.test.tsx src/features/account/class-memberships.test.tsx
pnpm --filter @lingualoop/web e2e -- class-membership.spec.ts student.spec.ts
```

## Task 6A: Consolidate the teacher Class overview and Students search

**Files:**

- Modify: `apps/web/src/app/teach/classes/page.tsx`
- Modify: `apps/web/src/app/teach/classes/[id]/page.tsx`
- Modify: `apps/web/src/app/teach/students/page.tsx`
- Modify: `apps/web/src/features/classes/class-management.tsx`
- Create: `apps/web/src/features/classes/class-management.test.tsx`
- Modify: `apps/web/src/features/teacher/students/roster.tsx`
- Modify: `apps/web/src/features/teacher/students/roster.test.tsx`
- Modify: `apps/web/e2e/teacher-students.spec.ts`

**Red:** Cover the current-class overview, plain-language Students explanation, server-backed name/email search, filters, pagination, responsive student cards, and direct student-profile navigation. Add tenant/privacy cases proving search results are restricted to active learner memberships in the selected class and never include a learner from another class or school.

**Green:** Present Overview and Students as the first two destinations in one Class section with shared local navigation. Scope every roster query by active school, selected class, learner role, and permitted membership status before applying search or filters. Remove duplicated student lists from the dashboard and class detail. Keep student profile and privacy behavior unchanged.

**Verify:**

```powershell
pnpm --filter @lingualoop/web test -- src/features/classes/class-management.test.tsx src/features/teacher/students/roster.test.tsx
pnpm --filter @lingualoop/web e2e -- teacher-students.spec.ts
```

## Task 6B: Simplify requests, invitations, and the class code

**Files:**

- Modify: `apps/web/src/app/teach/classes/[id]/page.tsx`
- Modify: `apps/web/src/features/classes/class-management.tsx`
- Modify: `apps/web/src/features/classes/class-management.test.tsx`
- Modify: `apps/web/src/features/teacher/students/student-controls.tsx`
- Modify: `apps/web/src/features/teacher/students/student-controls.test.tsx`
- Use pre-existing service coverage: `apps/web/src/features/classes/membership-service.test.ts`
- Modify: `apps/web/e2e/class-membership.spec.ts`

**Red:** Cover pending request approval/rejection, an existing-account add, a new-account invitation, copy, resend, revoke, expiry presentation, class-code copy, rotate-code confirmation, and clear recoverable error/pending feedback. Add privacy tests for an exact email belonging to an account in another school: the teacher receives the same neutral success contract, learns nothing about other memberships, and any authorized new membership is created only in the active school and selected class.

**Green:** Add Requests, Invitations, and Settings to the Class section. Use one “Add student” action and disclose only whether the current-class access was prepared, without revealing whether the email already has an account or belongs to another school. Explain approval and expiry in plain language. An exact normalized email lookup may resolve a shared identity so legitimate multi-school membership continues to work, but it must never return or expose other tenant data. Keep every read result and mutation scoped to the active school and selected class.

**Verify:**

```powershell
pnpm --filter @lingualoop/web test -- src/features/classes/class-management.test.tsx src/features/teacher/students/student-controls.test.tsx src/features/classes/membership-service.test.ts
pnpm --filter @lingualoop/web e2e -- class-membership.spec.ts
```

## Task 7: Repair lesson and test authoring ergonomics

**Files:**

- Modify: `apps/web/src/features/teacher/lesson-builder.tsx`
- Modify: `apps/web/src/features/teacher/lesson-builder.test.tsx`
- Modify: `apps/web/src/features/teacher/test-builder.tsx`
- Modify: `apps/web/src/features/teacher/test-builder.test.tsx`
- Create: `apps/web/src/components/editor-action-bar.tsx`
- Create: `apps/web/src/components/editor-action-bar.test.tsx`
- Modify: `apps/web/src/features/teacher/actions.ts`
- Modify: `apps/web/src/features/teacher/actions.test.ts`

**Red:** Add tests that every select has an accessible name, item/question controls meet named-button requirements, mouse and keyboard item/question reordering persists in the submitted order, save failures preserve form state and clear pending state, the action bar remains reachable, preview does not persist, save draft persists, and AI suggestions require review before apply and can be undone.

**Green:** Organize editors into Basics, Items or Questions, Resources, and Publish. Add a sticky responsive Save draft, Preview, Publish action bar. Label all selects. Keep edit/reorder controls visible and touch-sized. Validate resource URLs. Make AI suggestion secondary and reversible. Apply the same interaction contract to lessons and tests.

**Verify:**

```powershell
pnpm --filter @lingualoop/web test -- src/features/teacher/lesson-builder.test.tsx src/features/teacher/test-builder.test.tsx src/components/editor-action-bar.test.tsx src/features/teacher/actions.test.ts
```

## Task 8: Add meaningful teacher preview and detail hierarchy

**Files:**

- Modify: `apps/web/src/app/teach/lessons/[id]/page.tsx`
- Modify: `apps/web/src/app/teach/tests/[id]/page.tsx`
- Modify: `apps/web/src/app/teach/lessons/[id]/edit/page.tsx`
- Modify: `apps/web/src/app/teach/tests/[id]/edit/page.tsx`
- Create: `apps/web/src/features/content/lesson-preview.tsx`
- Create: `apps/web/src/features/content/test-preview.tsx`
- Create: `apps/web/src/features/content/lesson-preview.test.tsx`
- Use pre-existing version coverage: `apps/web/src/features/teacher/content/version-service.test.ts`
- Modify: `apps/web/src/app/app/lessons/[id]/page.tsx`
- Modify: `apps/web/e2e/content-lifecycle.spec.ts`

**Red:** Cover teacher-visible latest content, resources, item/question sequence, learner-view preview, “Edit lesson/test” labels, published-version explanation, and direct assignment action. Prove that preview never exposes answer keys to learner code paths.

**Green:** Reuse safe presentational preview components between teacher and learner views. Make content and its next action primary; move version history and recent assignments into secondary sections. Replace “Edit as new version” with plain-language editing plus a concise immutable-version explanation.

**Verify:**

```powershell
pnpm --filter @lingualoop/web test -- src/features/content/lesson-preview.test.tsx src/features/teacher/content/version-service.test.ts
pnpm --filter @lingualoop/web e2e -- content-lifecycle.spec.ts assessment-access.spec.ts
```

## Task 9: Prioritize dashboards and remove misleading empty states

**Files:**

- Modify: `apps/web/src/app/teach/page.tsx`
- Modify: `apps/web/src/features/student/home.tsx`
- Modify: `apps/web/src/features/student/progress/progress-dashboard.tsx`
- Modify: `apps/web/src/app/app/progress/page.tsx`
- Modify: `apps/web/src/app/teach/reports/page.tsx`
- Create: `apps/web/src/components/next-action-card.tsx`
- Create: `apps/web/src/components/empty-state.tsx`
- Create: `apps/web/src/components/next-action-card.test.tsx`
- Create: `apps/web/src/components/empty-state.test.tsx`
- Use pre-existing progress coverage: `apps/web/src/features/student/progress/service.test.ts`
- Modify: `apps/web/e2e/student.spec.ts`
- Modify: `apps/web/e2e/teacher.spec.ts`

**Red:** Assert one primary next action, linked attention counts, no empty level bars for unknown evidence, actionable empty states, and no duplicate full notification section on Home.

**Green:** Learner Home prioritizes Continue learning, due review, and due tests. Teacher Home prioritizes requests, grading, and upcoming assignments. Move repeated summaries behind their section links. Replace zero-width unknown progress with “Not assessed yet” and a placement or teacher-assessment action.

**Verify:**

```powershell
pnpm --filter @lingualoop/web test -- src/components/next-action-card.test.tsx src/components/empty-state.test.tsx src/features/student/progress/service.test.ts
pnpm --filter @lingualoop/web e2e -- student.spec.ts teacher.spec.ts
```

## Task 10: Aggregate repeated notifications and centralize writes

**Files:**

- Modify: `apps/web/src/features/notifications/service.ts`
- Modify: `apps/web/src/features/notifications/service.test.ts`
- Modify: `apps/web/src/features/student/actions.ts`
- Modify notification callers under: `apps/web/src/features/classes`, `teacher/assignments`, `teacher/challenges`, `teacher/grading`, `teacher/messages`, and `teacher/students`
- Modify: `apps/web/src/app/notifications/page.tsx`
- Modify: `apps/web/e2e/engagement-insights.spec.ts`

**Red:** Add service tests for grouping consecutive identical notifications into one view item with a count, preserving distinct domain events, class-safe destinations, unread state, and role-appropriate labels. Add a regression test proving student capture uses the centralized service.

**Green:** Route all notification writes through the centralized service. Remove the direct raw notification write in student capture. Aggregate consecutive identical inbox entries in the read model without deleting history or collapsing legitimate later events. Group the inbox by date and keep the header count synchronized with unread records.

**Verify:**

```powershell
pnpm --filter @lingualoop/web test -- src/features/notifications/service.test.ts
pnpm --filter @lingualoop/web e2e -- engagement-insights.spec.ts
```

## Task 11: Complete the cross-screen accessibility and visual-consistency sweep

**Files:**

- Modify: `packages/ui/src/*` only where a shared primitive already exists or clearly belongs there
- Modify: `apps/web/src/app/globals.css`
- Modify: `apps/web/src/components/icon.tsx`
- Modify affected route/components discovered by the audit
- Create: `apps/web/e2e/accessibility.spec.ts`
- Modify: `apps/web/package.json` to add `@axe-core/playwright` as a development dependency
- Modify: `pnpm-lock.yaml` only through the scoped pnpm dependency installation
- Create: `docs/reviews/implementation/ux-remediation-matrix.md`

**Red:** Add an accessibility E2E suite for the shell, class chooser, learner class, teacher Students, lesson editor, test editor, lesson detail, learner Home, and notifications. Add component or browser assertions for 44 by 44 pixel touch targets and `prefers-reduced-motion: reduce`. Populate a route matrix covering all authenticated routes at desktop and mobile widths.

**Green:** Fix every serious or critical violation and all matrix issues, including unlabeled controls, small icon actions, wrapped button labels, clipped sidebar content, horizontal overflow, inconsistent empty states, and status feedback. Standardize page headers, section tabs, action bars, empty states, and responsive list/card behavior. Keep local icons unless a packaged icon dependency is explicitly introduced and verified.

**Verify:**

```powershell
pnpm --filter @lingualoop/web e2e -- accessibility.spec.ts
pnpm --filter @lingualoop/web lint
pnpm --filter @lingualoop/web build
```

## Task 12: Remove residual workspace language and compatibility debt

**Files:**

- Modify remaining application and E2E files reported by `rg`
- Modify: `packages/db/prisma/schema.prisma` comments only where application terminology leaks
- Modify: `docs/reviews/implementation/requirements-matrix.md`
- Modify: `docs/reviews/implementation/ux-remediation-matrix.md`

**Red:** Run the terminology contract from Task 1 and `rg`, then record every residual occurrence in the UX remediation matrix with an owner and classification: user-facing, application-domain, compatibility transport, or package-manager protocol.

**Green:** Replace all user-facing and application-domain occurrences in copy, types, functions, comments, error codes, tests, and file names. Retain only the pnpm protocol and the server-level compatibility redirect. The redirect is not a rendered product concept and canonicalizes immediately to `/choose-class`. Re-run imports, type checking, and the terminology test after each batch. Remove the compatibility redirect after the stored-link support window in a later breaking-release plan.

**Verify:**

```powershell
pnpm --filter @lingualoop/web exec vitest run src/lib/user-facing-terminology.test.ts
rg -n -i "workspace" apps/web packages/types packages/db --glob "!package.json" --glob "!pnpm-lock.yaml"
```

Expected: only the compatibility route or explicitly allowlisted internal migration reference remains.

## Task 13: Full regression and browser acceptance

**Files:**

- Modify documentation only for verified final evidence.

**Run in order:**

```powershell
pnpm lint
pnpm test
pnpm build
pnpm --filter @lingualoop/web e2e
```

Then run local browser QA with seeded learner, teacher, and admin accounts at 1440 by 900, 1024 by 768, 390 by 844, and 320 by 568. Verify:

- Sign in and class selection.
- Learner request, pending state, cancellation, and teacher approval.
- Teacher add/invite, student search, student detail, and class switching.
- Lesson open, edit, preview, save, publish, and assign.
- Test authoring and submission error recovery.
- Notifications, Account, role/class switch, and Log out.
- Keyboard-only shell and dialog operation.
- No serious or critical accessibility violations.
- No clipped navigation, wrapped critical actions, or horizontal page overflow.

Record exact command totals, browser scenarios, known non-blocking issues, and file evidence in both implementation matrices. Do not claim completion from route existence or a production build alone.

## Release checkpoints

1. **Checkpoint A:** Tasks 1 to 4. Terminology, chooser, and shell are stable.
2. **Checkpoint B:** Tasks 5 and 6. Learner and teacher class flows are understandable end to end.
3. **Checkpoint C:** Tasks 7 and 8. Authoring and preview flows are reliable.
4. **Checkpoint D:** Tasks 9 to 12. Dashboards, notifications, accessibility, and consistency are complete.
5. **Checkpoint E:** Task 13. Full regression and visual evidence pass.

Because the current tree already contains a large uncommitted remediation, stop at each checkpoint for a diff review and test evidence. Do not create commits unless the user explicitly requests them.
