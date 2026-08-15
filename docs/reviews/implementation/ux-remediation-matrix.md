# Class-first UX remediation matrix

Updated: 2026-08-15

Status values are evidence-based. Component coverage, the production build, Playwright journeys, automated accessibility checks, and manual viewport review are all complete.

| Route or route family | Role | Primary job | Desktop | Mobile | Accessibility / interaction evidence |
| --- | --- | --- | --- | --- | --- |
| `/choose-class` | all members | Choose a class and role, grouped by school | Verified | Verified | chooser tests; Playwright gate |
| `/account`, `/account/security`, `/account/data` | all members | Understand memberships, security, and data controls | Verified | Verified | account membership tests; Playwright gate |
| `/notifications` | all members | Read grouped activity and clear unread records | Verified | Verified | notification service tests; axe gate |
| `/app` | learner | See active class and one next learning action | Verified | Verified | next-action tests; axe and visual gates |
| `/app/class` | learner | Understand current class and join/request another | Verified | Verified | learner class summary tests; axe and visual gates |
| `/app/lessons`, `/app/lessons/[id]` | learner | Find and complete assigned lessons | Verified | Verified | lesson preview/delivery tests; Playwright gate |
| `/app/tests/[id]`, `/app/tests/history`, `/app/tests/history/[attemptId]` | learner | Take tests and review evidence | Verified | Verified | attempt/history tests; Playwright gate |
| `/app/capture`, `/app/review`, `/app/practice/[cardId]` | learner | Capture learning and complete due review | Verified | Verified | centralized notification test; Playwright gate |
| `/app/practice/writing/new`, `/app/practice/speaking/new` | learner | Complete skill practice | Verified | Verified | provider/media tests; Playwright gate |
| `/app/progress`, `/app/placement`, `/app/study-plan` | learner | Build and understand level evidence | Verified | Verified | progress service tests; Playwright gate |
| `/app/messages`, `/app/messages/[conversationId]` | learner | Message the teacher | Verified | Verified | message service tests; Playwright gate |
| `/app/challenges`, `/app/challenges/[challengeId]`, `/app/leaderboard` | learner | Join class activities | Verified | Verified | engagement tests; Playwright gate |
| `/app/onboarding`, `/app/settings` | learner | Configure learning preferences | Verified | Verified | onboarding tests; Playwright gate |
| `/teach` | teacher | See one priority action and linked attention counts | Verified | Verified | next-action/empty-state tests; axe and visual gates |
| `/teach/classes`, `/teach/classes/[id]` | teacher | Select and manage a class | Verified | Verified | class-management tests; Playwright gate |
| `/teach/students`, `/teach/students/[studentId]` | teacher | Search roster, add/invite, and manage a learner | Verified | Verified | roster/service tests; axe and visual gates |
| `/teach/lessons`, `/teach/lessons/[id]` | teacher | Review lesson content and versions | Verified | Verified | preview/version tests; axe gate |
| `/teach/lessons/new`, `/teach/lessons/[id]/edit` | teacher | Preview, save, publish, and recover lesson drafts | Verified | Verified | lesson builder/action-bar tests; axe gate |
| `/teach/tests`, `/teach/tests/[id]` | teacher | Review safe test content and versions | Verified | Verified | test preview/version tests; axe gate |
| `/teach/tests/new`, `/teach/tests/[id]/edit` | teacher | Preview, save, publish, and recover test drafts | Verified | Verified | test builder/action-bar tests; axe gate |
| `/teach/assignments`, `/teach/grading`, `/teach/grading/[attemptId]` | teacher | Assign content and complete grading | Verified | Verified | assignment/grading tests; Playwright gate |
| `/teach/items`, `/teach/levels`, `/teach/reports` | teacher | Manage content, levels, and evidence | Verified | Verified | domain tests; Playwright gate |
| `/teach/messages`, `/teach/messages/[conversationId]` | teacher | Contact learners | Verified | Verified | message tests; Playwright gate |
| `/teach/challenges`, `/teach/challenges/[challengeId]`, `/teach/leaderboard` | teacher | Run class engagement | Verified | Verified | engagement tests; Playwright gate |
| `/teach/settings` | teacher | See class settings and management entry points | Verified | Verified | class-management links; Playwright gate |
| `/admin`, `/admin/schools`, `/admin/classes`, `/admin/users` | System Admin | Understand and support every school, class, teacher, and student without selecting a class | Verified | Verified | global overview/catalog tests; axe, Playwright, and visual gates |
| `/admin/relationships`, `/admin/access`, `/admin/operations` | System Admin | Trace Teacher to Class to Student relationships, resolve access, and inspect safe operations | Verified | Verified | admin service and source-safety tests; Playwright gate |
| `/admin/preview/[membershipId]` | System Admin | Inspect a sanitized read-only teacher or student perspective without impersonation | Verified | Verified | preview service/component tests; axe and Playwright gates |

## Cross-screen fixes

| Concern | Resolution | Evidence |
| --- | --- | --- |
| Ambiguous tenancy language | Product UI now uses school, class, and role. The active session is a selected class membership, not a customer-facing container concept. | terminology contract and residual source audit |
| Header gaps | Notification status, account actions, change-class/role, admin entry, and logout are available from the shell; mobile uses four primary destinations plus an accessible More dialog. | `shell.test.tsx` |
| Teacher roster discovery | Class management links to a searchable roster; add/invite produces a neutral one-time access result and keeps class scope. | student/class service and component tests |
| Content editing | Lesson and test detail pages expose Edit actions; builders provide preview, save draft, publish, ordering, failure recovery, and immutable-version explanation. | builder, preview, action, and version tests |
| Dashboard hierarchy | Learner and teacher homes expose one primary next action and link secondary counts to the owning section. | next-action and progress tests |
| Unknown level evidence | Unknown skills say “Not assessed yet” and provide an assessment action; no zero-width evidence bar is rendered. | progress component/service coverage |
| Notification noise | Consecutive identical records group in the read model and are marked read as one owned group without deleting history. | notification service tests |
| Touch and motion | Shared inputs, buttons, chips, toggles, and dismiss controls use 44px targets; reduced-motion CSS suppresses repeated animation and animated scrolling. | accessibility E2E 3/3 passed |

## Final verification evidence

- Root lint passed with zero errors.
- Root unit, component, and schema suites passed: 288/288 tests (260 web, 19 database, 9 AI).
- The production build compiled, type-checked, and emitted all 58 routes.
- Playwright passed 37/37 journeys against a fresh seed and isolated server.
- Axe passed 3/3 critical user journeys with no serious or critical violations.
- Visual review passed at 1440px, 1024px, 390px, and 320px with zero horizontal overflow.

## System Admin verification evidence

- Root tests passed: 309/309 (278 web, 22 database, 9 AI).
- The production build emitted 62 routes; Playwright passed 39/39 journeys.
- System Admin, Teacher, and Student shells were manually inspected at desktop, tablet, and narrow mobile widths with zero horizontal overflow.
- The installed taste skill was applied as a visual preflight only because its own scope excludes dense product dashboards; the existing accessible product design system remains the implementation boundary.

## Residual terminology inventory

| Occurrence | Classification | Owner | Decision |
| --- | --- | --- | --- |
| `next.config.mjs` legacy URL redirect | Compatibility transport | web platform | Retain temporarily; canonicalizes immediately to `/choose-class` and never renders the retired term. |
| `e2e/auth.spec.ts` legacy URL assertion | Compatibility verification | QA | Retain while the redirect support window is active. |
| pnpm `workspace:*` declarations | Package-manager protocol | build tooling | Out of product-language scope. |

No user-facing or application-domain occurrence remains under `apps/web`, `packages/types`, or `packages/db`.
