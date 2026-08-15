# Class-First UX Dirty-Tree Preflight

**Captured:** 2026-08-15
**Branch:** master, used with explicit user authorization
**Policy:** Preserve and extend the existing remediation. Do not stash, reset, checkout, or replace whole files.

## Reconciliation rules

- Every plan-owned file already marked modified or untracked must be read in full and diffed immediately before editing.
- Existing behavior and tests are the baseline. A plan patch may extend or deliberately supersede a current change only when the focused test proves the new contract.
- After each task: run `git diff --check`, inspect the focused diff, and confirm no unrelated file changed.
- The large untracked set is prior remediation owned by the user. It must not be removed.

## Plan-owned overlap at start

```text
Exit code: 0
Wall time: 0.9 seconds
Output:
 M apps/web/src/components/shell.tsx
 M apps/web/src/features/auth/actions.ts
 M apps/web/src/features/teacher/lesson-builder.tsx
 M apps/web/src/features/teacher/test-builder.tsx
 M apps/web/src/lib/auth.ts
 M packages/types/src/index.ts
?? apps/web/src/features/classes/
?? apps/web/src/features/notifications/
?? apps/web/src/lib/auth/session-service.ts
```

These files already contain the prior functional remediation. The class-first work will patch them incrementally after reading their current content and tests.

## Existing tracked diff summary

```text
Exit code: 0
Wall time: 1 seconds
Output:
 apps/web/.env.example                              |    6 +
 apps/web/e2e/admin.spec.ts                         |   15 +-
 apps/web/e2e/student.spec.ts                       |   98 +-
 apps/web/e2e/teacher.spec.ts                       |   30 +-
 apps/web/package.json                              |    8 +-
 apps/web/playwright.config.ts                      |   16 +-
 apps/web/postcss.config.mjs                        |    4 +-
 apps/web/src/app/(auth)/login/page.tsx             |   18 +-
 apps/web/src/app/(auth)/register/page.tsx          |   14 +-
 apps/web/src/app/admin/layout.tsx                  |   22 +-
 apps/web/src/app/admin/page.tsx                    |   65 +-
 apps/web/src/app/app/capture/page.tsx              |    4 +-
 apps/web/src/app/app/layout.tsx                    |   35 +-
 apps/web/src/app/app/lessons/[id]/page.tsx         |  152 +-
 apps/web/src/app/app/lessons/page.tsx              |   77 +-
 apps/web/src/app/app/page.tsx                      |    8 +-
 apps/web/src/app/app/progress/page.tsx             |  117 +-
 apps/web/src/app/app/settings/page.tsx             |    4 +-
 apps/web/src/app/app/tests/[id]/page.tsx           |   15 +-
 apps/web/src/app/error.tsx                         |    5 +-
 apps/web/src/app/globals.css                       |   12 +-
 apps/web/src/app/layout.tsx                        |   10 -
 apps/web/src/app/page.tsx                          |    3 +-
 apps/web/src/app/teach/items/page.tsx              |    8 +-
 apps/web/src/app/teach/layout.tsx                  |   22 +-
 apps/web/src/app/teach/lessons/page.tsx            |   18 +-
 apps/web/src/app/teach/levels/page.tsx             |   27 +-
 apps/web/src/app/teach/page.tsx                    |   68 +-
 apps/web/src/app/teach/settings/page.tsx           |   10 +-
 apps/web/src/app/teach/tests/page.tsx              |   15 +-
 apps/web/src/components/shell.tsx                  |  262 +-
 apps/web/src/features/auth/actions.ts              |   95 +-
 apps/web/src/features/auth/forms.tsx               |   59 +-
 apps/web/src/features/student/actions.ts           |  136 +-
 apps/web/src/features/student/capture.tsx          |    9 +-
 apps/web/src/features/student/home.tsx             |  123 +-
 apps/web/src/features/student/settings-actions.ts  |   38 +-
 apps/web/src/features/student/settings.tsx         |   12 +-
 apps/web/src/features/student/test-runner.tsx      |  277 +-
 apps/web/src/features/teacher/actions.ts           |  265 +-
 apps/web/src/features/teacher/items.tsx            |   11 +-
 apps/web/src/features/teacher/lesson-builder.tsx   |  222 +-
 apps/web/src/features/teacher/levels.tsx           |   15 +-
 apps/web/src/features/teacher/teacher-settings.tsx |   29 +-
 apps/web/src/features/teacher/test-builder.tsx     |  148 +-
 apps/web/src/lib/auth.ts                           |  155 +-
 apps/web/src/lib/env.ts                            |   42 +-
 apps/web/src/lib/session-token.test.ts             |   26 +-
 apps/web/src/lib/session-token.ts                  |   51 +-
 apps/web/src/middleware.ts                         |   10 +-
 apps/web/vitest.config.ts                          |    9 +
 package.json                                       |    6 +-
 packages/db/package.json                           |    1 +
 packages/db/prisma/schema.prisma                   |  901 ++++-
 packages/db/prisma/seed.ts                         |  144 +-
 packages/db/src/index.ts                           |   10 +
 packages/types/src/index.ts                        |  222 +-
 pnpm-lock.yaml                                     | 3827 +++++++++++++++++++-
 turbo.json                                         |    1 +
 59 files changed, 6685 insertions(+), 1327 deletions(-)
warning: in the working copy of 'apps/web/.env.example', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/e2e/admin.spec.ts', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/e2e/student.spec.ts', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/e2e/teacher.spec.ts', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/package.json', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/playwright.config.ts', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/postcss.config.mjs', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/app/(auth)/login/page.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/app/(auth)/register/page.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/app/admin/layout.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/app/admin/page.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/app/app/capture/page.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/app/app/layout.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/app/app/lessons/[id]/page.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/app/app/lessons/page.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/app/app/page.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/app/app/progress/page.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/app/app/settings/page.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/app/app/tests/[id]/page.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/app/error.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/app/globals.css', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/app/layout.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/app/page.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/app/teach/items/page.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/app/teach/layout.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/app/teach/lessons/page.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/app/teach/levels/page.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/app/teach/page.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/app/teach/settings/page.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/app/teach/tests/page.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/components/shell.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/features/auth/actions.ts', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/features/auth/forms.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/features/student/actions.ts', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/features/student/capture.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/features/student/home.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/features/student/settings-actions.ts', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/features/student/settings.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/features/student/test-runner.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/features/teacher/actions.ts', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/features/teacher/items.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/features/teacher/lesson-builder.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/features/teacher/levels.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/features/teacher/teacher-settings.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/features/teacher/test-builder.tsx', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/lib/auth.ts', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/lib/env.ts', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/lib/session-token.test.ts', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/lib/session-token.ts', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/src/middleware.ts', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'apps/web/vitest.config.ts', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'package.json', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'packages/db/package.json', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'packages/db/prisma/schema.prisma', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'packages/db/prisma/seed.ts', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'packages/db/src/index.ts', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'packages/types/src/index.ts', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'pnpm-lock.yaml', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'turbo.json', LF will be replaced by CRLF the next time Git touches it
```

## Full modified and untracked inventory

```text
Exit code: 0
Wall time: 0.9 seconds
Output:
 M apps/web/.env.example
 M apps/web/e2e/admin.spec.ts
 M apps/web/e2e/student.spec.ts
 M apps/web/e2e/teacher.spec.ts
 M apps/web/package.json
 M apps/web/playwright.config.ts
 M apps/web/postcss.config.mjs
 M apps/web/src/app/(auth)/login/page.tsx
 M apps/web/src/app/(auth)/register/page.tsx
 M apps/web/src/app/admin/layout.tsx
 M apps/web/src/app/admin/page.tsx
 M apps/web/src/app/app/capture/page.tsx
 M apps/web/src/app/app/layout.tsx
 M apps/web/src/app/app/lessons/[id]/page.tsx
 M apps/web/src/app/app/lessons/page.tsx
 M apps/web/src/app/app/page.tsx
 M apps/web/src/app/app/progress/page.tsx
 M apps/web/src/app/app/settings/page.tsx
 M apps/web/src/app/app/tests/[id]/page.tsx
 M apps/web/src/app/error.tsx
 M apps/web/src/app/globals.css
 M apps/web/src/app/layout.tsx
 M apps/web/src/app/page.tsx
 M apps/web/src/app/teach/items/page.tsx
 M apps/web/src/app/teach/layout.tsx
 M apps/web/src/app/teach/lessons/page.tsx
 M apps/web/src/app/teach/levels/page.tsx
 M apps/web/src/app/teach/page.tsx
 M apps/web/src/app/teach/settings/page.tsx
 M apps/web/src/app/teach/tests/page.tsx
 M apps/web/src/components/shell.tsx
 M apps/web/src/features/auth/actions.ts
 M apps/web/src/features/auth/forms.tsx
 M apps/web/src/features/student/actions.ts
 M apps/web/src/features/student/capture.tsx
 M apps/web/src/features/student/home.tsx
 M apps/web/src/features/student/settings-actions.ts
 M apps/web/src/features/student/settings.tsx
 M apps/web/src/features/student/test-runner.tsx
 M apps/web/src/features/teacher/actions.ts
 M apps/web/src/features/teacher/items.tsx
 M apps/web/src/features/teacher/lesson-builder.tsx
 M apps/web/src/features/teacher/levels.tsx
 M apps/web/src/features/teacher/teacher-settings.tsx
 M apps/web/src/features/teacher/test-builder.tsx
 M apps/web/src/lib/auth.ts
 M apps/web/src/lib/env.ts
 M apps/web/src/lib/session-token.test.ts
 M apps/web/src/lib/session-token.ts
 M apps/web/src/middleware.ts
 M apps/web/vitest.config.ts
 M package.json
 M packages/db/package.json
 M packages/db/prisma/schema.prisma
 M packages/db/prisma/seed.ts
 M packages/db/src/index.ts
 M packages/types/src/index.ts
 M pnpm-lock.yaml
 M turbo.json
?? apps/web/e2e/assessment-access.spec.ts
?? apps/web/e2e/auth.spec.ts
?? apps/web/e2e/class-membership.spec.ts
?? apps/web/e2e/content-lifecycle.spec.ts
?? apps/web/e2e/engagement-insights.spec.ts
?? apps/web/e2e/global-teardown.mjs
?? apps/web/e2e/grading.spec.ts
?? apps/web/e2e/helpers.ts
?? apps/web/e2e/start-test-server.mjs
?? apps/web/e2e/teacher-students.spec.ts
?? apps/web/eslint.config.mjs
?? apps/web/src/app/account/
?? apps/web/src/app/admin/account-requests/
?? apps/web/src/app/admin/ai-usage/
?? apps/web/src/app/admin/audit/
?? apps/web/src/app/admin/classes/
?? apps/web/src/app/admin/development-outbox/
?? apps/web/src/app/admin/invitations/
?? apps/web/src/app/admin/organizations/
?? apps/web/src/app/admin/users/
?? apps/web/src/app/app/challenges/
?? apps/web/src/app/app/class/
?? apps/web/src/app/app/leaderboard/
?? apps/web/src/app/app/messages/
?? apps/web/src/app/app/onboarding/
?? apps/web/src/app/app/placement/
?? apps/web/src/app/app/practice/
?? apps/web/src/app/app/review/
?? apps/web/src/app/app/study-plan/
?? apps/web/src/app/app/tests/history/
?? apps/web/src/app/forgot-password/
?? apps/web/src/app/invite/
?? apps/web/src/app/join/
?? apps/web/src/app/no-access/
?? apps/web/src/app/notifications/
?? apps/web/src/app/reset-password/
?? apps/web/src/app/teach/assignments/
?? apps/web/src/app/teach/challenges/
?? apps/web/src/app/teach/classes/
?? apps/web/src/app/teach/grading/
?? apps/web/src/app/teach/leaderboard/
?? apps/web/src/app/teach/lessons/[id]/
?? apps/web/src/app/teach/messages/
?? apps/web/src/app/teach/reports/
?? apps/web/src/app/teach/students/
?? apps/web/src/app/teach/tests/[id]/
?? apps/web/src/app/verify-email/
?? apps/web/src/app/workspaces/
?? apps/web/src/components/confirmation-dialog.test.tsx
?? apps/web/src/components/confirmation-dialog.tsx
?? apps/web/src/components/icon.tsx
?? apps/web/src/components/shell.test.tsx
?? apps/web/src/components/source-safety.test.ts
?? apps/web/src/features/account/
?? apps/web/src/features/admin/
?? apps/web/src/features/auth/account-token-service.test.ts
?? apps/web/src/features/auth/account-token-service.ts
?? apps/web/src/features/auth/actions.test.ts
?? apps/web/src/features/auth/demo-accounts.test.ts
?? apps/web/src/features/auth/demo-accounts.ts
?? apps/web/src/features/auth/recovery-actions.ts
?? apps/web/src/features/auth/recovery-forms.tsx
?? apps/web/src/features/auth/registration.test.ts
?? apps/web/src/features/auth/registration.ts
?? apps/web/src/features/classes/
?? apps/web/src/features/content/
?? apps/web/src/features/notifications/
?? apps/web/src/features/student/assessment-policy.test.ts
?? apps/web/src/features/student/assessment-policy.ts
?? apps/web/src/features/student/attempt-service.test.ts
?? apps/web/src/features/student/attempt-service.ts
?? apps/web/src/features/student/complete-lesson-button.tsx
?? apps/web/src/features/student/lesson-actions.ts
?? apps/web/src/features/student/lesson-delivery-service.test.ts
?? apps/web/src/features/student/lesson-delivery-service.ts
?? apps/web/src/features/student/onboarding/
?? apps/web/src/features/student/practice/
?? apps/web/src/features/student/progress-policy.test.ts
?? apps/web/src/features/student/progress-policy.ts
?? apps/web/src/features/student/progress/
?? apps/web/src/features/student/study-plan/
?? apps/web/src/features/student/test-runner.test.tsx
?? apps/web/src/features/teacher/actions.test.ts
?? apps/web/src/features/teacher/assignments/
?? apps/web/src/features/teacher/challenges/
?? apps/web/src/features/teacher/content/
?? apps/web/src/features/teacher/grading/
?? apps/web/src/features/teacher/leaderboard/
?? apps/web/src/features/teacher/lesson-builder.test.tsx
?? apps/web/src/features/teacher/lesson-service.test.ts
?? apps/web/src/features/teacher/lesson-service.ts
?? apps/web/src/features/teacher/messages/
?? apps/web/src/features/teacher/reports/
?? apps/web/src/features/teacher/roster-view.test.ts
?? apps/web/src/features/teacher/roster-view.ts
?? apps/web/src/features/teacher/students/
?? apps/web/src/features/teacher/test-builder.test.tsx
?? apps/web/src/features/teacher/test-service.test.ts
?? apps/web/src/features/teacher/test-service.ts
?? apps/web/src/features/workspaces/
?? apps/web/src/lib/auth/
?? apps/web/src/lib/email/
?? apps/web/src/lib/media/
?? apps/web/src/lib/membership-access.test.ts
?? apps/web/src/lib/membership-access.ts
?? apps/web/src/lib/rate-limit/
?? apps/web/src/lib/session-secret.test.ts
?? apps/web/src/lib/session-secret.ts
?? docs/reviews/implementation/
?? docs/superpowers/plans/
?? docs/superpowers/specs/2026-08-14-product-completeness-remediation-design.md
?? docs/superpowers/specs/2026-08-14-security-assessment-remediation-design.md
?? docs/superpowers/specs/2026-08-15-simple-class-first-ux-remediation-design.md
?? packages/db/backups/
?? packages/db/prisma/backfill-content-versions.ts
?? packages/db/src/account-operations-schema.test.ts
?? packages/db/src/attempt-schema.test.ts
?? packages/db/src/class-code.test.ts
?? packages/db/src/class-code.ts
?? packages/db/src/class-lifecycle-schema.test.ts
?? packages/db/src/content-version-backfill.test.ts
?? packages/db/src/content-version-schema.test.ts
?? packages/db/src/engagement-schema.test.ts
?? packages/db/src/learner-loop-schema.test.ts
?? packages/db/src/teacher-student-schema.test.ts
```
