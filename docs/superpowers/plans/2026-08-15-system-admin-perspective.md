# LinguaLoop System Admin Perspective Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a true system-wide System Admin perspective alongside the class-scoped Teacher and Student perspectives.

**Architecture:** Store `system_admin` as an identity-level platform role and resolve it independently from class memberships. Keep teacher and student authorization class-scoped, give System Admin a dedicated shell and global read repositories, and implement role previews as sanitized admin projections rather than impersonated sessions.

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript, Prisma 6 with SQLite and `db push`, Vitest/React Testing Library, Playwright, axe-core, pnpm/Turbo.

**Spec:** `docs/superpowers/specs/2026-08-15-system-admin-perspective-design.md`

## Global Constraints

- Work directly in the existing `master` working tree; preserve unrelated changes.
- Do not commit, push, stage, or open a pull request without explicit user authorization.
- System Admin authority comes only from `User.platformRole === "system_admin"`.
- `User.role` remains physically present and inert; application and seed code must not read it for authorization or write it explicitly.
- Class authorization accepts only `learner` and `teacher` memberships.
- No email address, environment check, client parameter, or Boolean bypass may grant System Admin authority.
- Preview never rotates a session, imports user-role server actions, or exposes messages, notes, recordings, prompts, answers, or answer keys.
- Every System Admin mutation re-fetches targets server-side and appends a safe audit event.
- The release gate fails while unresolved legacy class `admin` memberships exist.
- Demo credentials are rendered only outside production.

---

## File map

### Data and contracts

- Modify `packages/db/prisma/schema.prisma` — add `User.platformRole` and index.
- Modify `packages/db/prisma/seed.ts` — seed the System Admin role, stop explicit `User.role` writes, and remove the fake admin membership.
- Create `packages/db/src/system-admin-remediation.ts` — pure remediation classification.
- Create `packages/db/src/system-admin-remediation.test.ts` — idempotence and unresolved-record tests.
- Create `packages/db/prisma/remediate-system-admin.ts` — `--check`/`--apply` database wrapper.
- Modify `packages/db/package.json` — expose the remediation command.
- Modify `packages/types/src/index.ts` — split platform and class role/session contracts.

### Authentication and perspective routing

- Modify `apps/web/src/lib/membership-access.ts` and its test — remove class `admin` authorization.
- Modify `apps/web/src/lib/auth.ts` — resolve `platformRole`, add `requireSystemAdmin`, and keep class guards independent.
- Create `apps/web/src/lib/platform-access.ts` and `.test.ts` — pure platform-role validation and session destination rules.
- Modify `apps/web/src/features/auth/actions.ts` and `.test.ts` — System Admin login routing and inert legacy role writes.
- Modify `apps/web/src/features/auth/demo-accounts.ts` and `.test.ts` — third local perspective.
- Modify class chooser/account membership components and tests — class roles only and explicit perspective switching.
- Modify teacher route guards and class services — remove legacy class-admin teaching access.

### System Admin domain and UI

- Create `apps/web/src/features/admin/overview-service.ts` and `.test.ts` — global counts and attention summaries.
- Create `apps/web/src/features/admin/catalog-service.ts` and `.test.ts` — schools, classes, people, relationships, and detail read models.
- Modify `apps/web/src/features/admin/service.ts` and `.test.ts` — global membership/account actions with no Boolean bypass.
- Modify `apps/web/src/features/admin/actions.ts` — `requireSystemAdmin`, target validation, safe audit events, and deletion protection.
- Create `apps/web/src/features/admin/preview-service.ts` and `.test.ts` — sanitized teacher/student projections.
- Create `apps/web/src/components/system-admin-shell.tsx` and `.test.tsx` — dedicated responsive admin navigation.
- Modify `apps/web/src/components/shell.tsx` and `.test.tsx` — show Administration based on `platformRole`, never a class-admin role.
- Modify `apps/web/src/app/account/layout.tsx` and `apps/web/src/app/notifications/page.tsx` — support membershipless System Admin header destinations.
- Modify `apps/web/src/app/admin/layout.tsx` and the existing admin pages.
- Create `/admin/schools`, `/admin/classes/[id]`, `/admin/users/[id]`, `/admin/relationships`, `/admin/access`, `/admin/operations`, and `/admin/preview/[membershipId]` routes.
- Retain `/admin/organizations` as a compatibility redirect to `/admin/schools`.

### Verification and documentation

- Modify `apps/web/e2e/admin.spec.ts`, `auth.spec.ts`, `accessibility.spec.ts`, and `visual-review.mjs`.
- Modify `docs/reviews/implementation/requirements-matrix.md` and `ux-remediation-matrix.md` with final evidence only after gates pass.

---

### Task 1: Add the platform-role schema and safe remediation workflow

**Files:**
- Modify: `packages/db/prisma/schema.prisma`
- Modify: `packages/db/prisma/seed.ts`
- Modify: `packages/db/package.json`
- Create: `packages/db/src/system-admin-remediation.ts`
- Create: `packages/db/src/system-admin-remediation.test.ts`
- Create: `packages/db/prisma/remediate-system-admin.ts`
- Create: `packages/db/src/system-admin-schema.test.ts`

**Interfaces:**
- Produces: `User.platformRole: string | null`.
- Produces: `planLegacyAdminRemediation(records, seedUserId)` returning `{ autoRemoveMembershipIds: string[]; unresolved: LegacyAdminMembership[] }`.
- Produces: `pnpm --filter @lingualoop/db db:remediate-system-admin -- --check|--apply`.

- [ ] **Step 1: Write failing schema and remediation tests**

```ts
it("stores platform authority independently from membership role", () => {
  expect(userModel.fields.platformRole).toMatchObject({ type: "String", isRequired: false });
});

it("auto-removes only the known seed membership", () => {
  expect(planLegacyAdminRemediation([
    { membershipId: "seed-m", userId: "seed-admin", email: "admin@lingualoop.dev" },
    { membershipId: "other-m", userId: "other", email: "owner@example.com" },
  ], "seed-admin")).toEqual({
    autoRemoveMembershipIds: ["seed-m"],
    unresolved: [{ membershipId: "other-m", userId: "other", email: "owner@example.com" }],
  });
});
```

- [ ] **Step 2: Run the focused database tests and confirm they fail**

Run: `pnpm --filter @lingualoop/db test -- src/system-admin-schema.test.ts src/system-admin-remediation.test.ts`
Expected: FAIL because `platformRole` and remediation functions do not exist.

- [ ] **Step 3: Add the schema field and pure remediation classifier**

```prisma
model User {
  // existing fields
  platformRole String?

  @@index([platformRole])
}
```

```ts
export interface LegacyAdminMembership {
  membershipId: string;
  userId: string;
  email: string;
}

export function planLegacyAdminRemediation(
  records: LegacyAdminMembership[],
  seedUserId: string | null,
): { autoRemoveMembershipIds: string[]; unresolved: LegacyAdminMembership[] } {
  return {
    autoRemoveMembershipIds: records.filter((item) => item.userId === seedUserId).map((item) => item.membershipId),
    unresolved: records.filter((item) => item.userId !== seedUserId),
  };
}
```

- [ ] **Step 4: Implement the idempotent database wrapper and seed changes**

The script must:

```ts
const legacy = await prisma.membership.findMany({
  where: { role: "admin" },
  select: { id: true, userId: true, user: { select: { email: true, platformRole: true } } },
});
```

In `--check`, print safe IDs/counts and exit non-zero when `unresolved.length > 0`. In `--apply`, delete only `autoRemoveMembershipIds`, then rerun the check. The seed sets `platformRole: "system_admin"`, does not provide `User.role`, and deletes any seeded admin membership by the deterministic user/class pair.

- [ ] **Step 5: Run schema generation, push, seed, and remediation twice**

Run:

```powershell
pnpm --filter @lingualoop/db generate
pnpm --filter @lingualoop/db db:push
pnpm --filter @lingualoop/db db:seed
pnpm --filter @lingualoop/db db:remediate-system-admin -- --apply
pnpm --filter @lingualoop/db db:seed
pnpm --filter @lingualoop/db db:remediate-system-admin -- --check
```

Expected: all commands exit 0; the second pass changes no records and reports zero unresolved class-admin memberships.

- [ ] **Step 6: Run focused tests and review the diff**

Run: `pnpm --filter @lingualoop/db test -- src/system-admin-schema.test.ts src/system-admin-remediation.test.ts`
Expected: PASS. Do not commit; record this task as a review checkpoint.

---

### Task 2: Split platform authority from class-session authorization

**Files:**
- Modify: `packages/types/src/index.ts`
- Modify: `apps/web/src/lib/membership-access.ts`
- Modify: `apps/web/src/lib/membership-access.test.ts`
- Create: `apps/web/src/lib/platform-access.ts`
- Create: `apps/web/src/lib/platform-access.test.ts`
- Modify: `apps/web/src/lib/auth.ts`
- Modify: `apps/web/src/lib/auth/session-service.test.ts`
- Modify: `apps/web/src/features/classes/actions.ts`
- Modify: `apps/web/src/features/classes/membership-service.ts`
- Modify: `apps/web/src/features/classes/membership-service.test.ts`
- Modify: `apps/web/src/app/teach/layout.tsx`
- Modify: `apps/web/src/app/teach/classes/page.tsx`
- Modify: `apps/web/src/app/teach/classes/[id]/page.tsx`
- Modify: `apps/web/src/app/teach/lessons/new/page.tsx`
- Modify: `apps/web/src/app/teach/tests/new/page.tsx`
- Modify: `apps/web/src/app/teach/messages/page.tsx`
- Modify: `apps/web/src/app/teach/messages/[conversationId]/page.tsx`
- Modify: `apps/web/src/features/teacher/messages/actions.ts`
- Modify: `apps/web/src/features/teacher/challenges/service.ts`
- Modify: `apps/web/src/app/account/page.tsx`

**Interfaces:**
- Produces: `ClassRole = "learner" | "teacher"`, `PlatformRole = "system_admin"`, and `Role = ClassRole` compatibility alias.
- Produces: `SystemAdminSessionUser` with identity fields and `platformRole: "system_admin"`, but no school/class/membership scope.
- Produces: `requireSystemAdmin(): Promise<SystemAdminSessionUser>`.
- Produces: `sessionDestination({ platformRole, role, membershipCount }): "/admin" | "/app" | "/teach" | "/choose-class" | "/join"`.

- [ ] **Step 1: Write failing platform-boundary tests**

```ts
it("prioritizes an identity-level system administrator", () => {
  expect(sessionDestination({ platformRole: "system_admin", role: null, membershipCount: 0 })).toBe("/admin");
});

it("does not accept legacy admin as a class role", () => {
  expect(selectMembership([
    { id: "m1", role: "admin", status: "active", classGroupId: "c1", orgId: "o1" },
  ], ["teacher"])).toBeNull();
});
```

- [ ] **Step 2: Run focused tests and confirm the old model fails**

Run: `pnpm --filter @lingualoop/web test -- src/lib/platform-access.test.ts src/lib/membership-access.test.ts`
Expected: FAIL because platform contracts do not exist and legacy admin still resolves as a teaching role.

- [ ] **Step 3: Implement explicit types and pure platform guards**

```ts
export type ClassRole = "learner" | "teacher";
export type Role = ClassRole;
export type PlatformRole = "system_admin";

export function isPlatformRole(value: unknown): value is PlatformRole {
  return value === "system_admin";
}
```

Update `SessionUser` with `platformRole: PlatformRole | null`; update `ScopedSessionUser` to class roles only; add `SystemAdminSessionUser` without non-null class fields.

- [ ] **Step 4: Refactor membership access to learner/teacher only**

Remove `admin` from role priority, `isRole`, `resolveTeachingScope`, class chooser destinations, and `canTeach`. Replace every `requireRole("teacher", "admin")`, teacher/admin query predicate, teacher/admin actor union, teacher messaging allowance, challenge actor check, and account membership filter in the listed files with class-only Teacher/Learner authorization. Any stored legacy value is filtered out; Task 1's release check ensures none remain unresolved.

- [ ] **Step 5: Implement database-backed System Admin resolution**

`getSessionIdentity()` selects `user.platformRole`. `requireSystemAdmin()` checks the freshly loaded value:

```ts
export async function requireSystemAdmin(): Promise<SystemAdminSessionUser> {
  const identity = await getSessionIdentity();
  if (!identity) redirect("/login");
  if (identity.platformRole !== "system_admin") redirect("/no-access");
  return {
    id: identity.id,
    email: identity.email,
    name: identity.name,
    platformRole: "system_admin",
    canTeach: identity.memberships.some((item) => item.role === "teacher"),
    canLearn: identity.memberships.some((item) => item.role === "learner"),
    membershipCount: identity.memberships.length,
  };
}
```

- [ ] **Step 6: Prove role revocation is effective without cookie expiry**

Extend auth tests so an opaque session remains structurally valid while a reloaded identity with `platformRole = null` is denied. Run:

`pnpm --filter @lingualoop/web test -- src/lib/platform-access.test.ts src/lib/membership-access.test.ts src/lib/auth/session-service.test.ts`

Expected: PASS. Do not commit; review class-access call sites for remaining `admin` allowances.

---

### Task 3: Add the third login perspective and correct routing

**Files:**
- Modify: `apps/web/src/features/auth/actions.ts`
- Modify: `apps/web/src/features/auth/actions.test.ts`
- Modify: `apps/web/src/features/auth/demo-accounts.ts`
- Modify: `apps/web/src/features/auth/demo-accounts.test.ts`
- Modify: `apps/web/src/features/auth/registration.ts`
- Modify: `apps/web/src/features/class-context/service.ts`
- Modify: `apps/web/src/features/class-context/service.test.ts`
- Modify: `apps/web/src/features/class-context/class-chooser.tsx`
- Modify: `apps/web/src/features/class-context/class-chooser.test.tsx`
- Modify: `apps/web/src/features/account/class-memberships.tsx`
- Modify: `apps/web/src/app/choose-class/page.tsx`
- Modify: `apps/web/src/components/shell.tsx`
- Modify: `apps/web/src/components/shell.test.tsx`

**Interfaces:**
- Consumes: `SessionUser.platformRole`, `sessionDestination`, and class-only membership selection from Task 2.
- Produces: three local `DemoAccount` entries and System Admin login with `activeMembershipId = null`.

- [ ] **Step 1: Write failing login and demo-account tests**

```ts
it("creates a membershipless System Admin session", async () => {
  mocks.findUser.mockResolvedValue({ ...loginUser, platformRole: "system_admin" });
  mocks.verifyPassword.mockResolvedValue(true);
  await expect(loginAction(validLoginForm())).resolves.toEqual({ ok: true, redirect: "/admin" });
  expect(mocks.createSession).toHaveBeenCalledWith("u1", null);
  expect(mocks.findMemberships).not.toHaveBeenCalled();
});

it("ignores the inert legacy User.role column", async () => {
  mocks.findUser.mockResolvedValue({ ...loginUser, role: "admin", platformRole: null });
  mocks.verifyPassword.mockResolvedValue(true);
  mocks.findMemberships.mockResolvedValue([]);
  await expect(loginAction(validLoginForm())).resolves.toEqual({ ok: true, redirect: "/join" });
});

expect(demoAccountsForEnvironment("development")).toContainEqual({
  label: "System Admin",
  email: "admin@lingualoop.dev",
  password: "password123",
});
```

- [ ] **Step 2: Run focused tests and confirm they fail**

Run: `pnpm --filter @lingualoop/web test -- src/features/auth/actions.test.ts src/features/auth/demo-accounts.test.ts src/features/class-context/service.test.ts src/features/class-context/class-chooser.test.tsx`
Expected: FAIL on missing platform routing and third demo account.

- [ ] **Step 3: Implement System Admin-first login**

After password verification, check the persisted platform role before loading class memberships. Create a membershipless session and route to `/admin`. Remove the explicit legacy `role` write from registration and assert `mocks.createUser` receives no `role` key.

- [ ] **Step 4: Restrict the chooser and account membership UI to class roles**

Remove `Open administration`, class-admin labels, and `/admin` from role destinations. Pass `platformRole` into the chooser so a membershipless System Admin is not redirected to `/join`. If a System Admin also has memberships, expose a separate **System administration** perspective entry driven by `platformRole`, not by a class card. In the shared teacher/student shell, show the Administration account-menu link only when `user.platformRole === "system_admin"`.

- [ ] **Step 5: Run the focused auth/chooser tests**

Run: `pnpm --filter @lingualoop/web test -- src/features/auth/actions.test.ts src/features/auth/demo-accounts.test.ts src/features/class-context/service.test.ts src/features/class-context/class-chooser.test.tsx`
Expected: PASS, including production omission of all demo credentials and development display of all three perspectives.

---

### Task 4: Replace organization-admin services with a global System Admin boundary

**Files:**
- Create: `apps/web/src/features/admin/overview-service.ts`
- Create: `apps/web/src/features/admin/overview-service.test.ts`
- Create: `apps/web/src/features/admin/catalog-service.ts`
- Create: `apps/web/src/features/admin/catalog-service.test.ts`
- Modify: `apps/web/src/features/admin/service.ts`
- Modify: `apps/web/src/features/admin/service.test.ts`
- Modify: `apps/web/src/features/admin/actions.ts`

**Interfaces:**
- Produces: `SystemAdminActor = Pick<SystemAdminSessionUser, "id" | "platformRole">`.
- Produces: `getSystemOverview(repository): Promise<SystemAdminOverview>`.
- Produces: paginated `listSchools`, `listClasses`, `listPeople`, and `listRelationships` read models.
- Produces: `changeMembership`, `createSchool`, `createClass`, `assignTeacher`, and protected account-deletion operations.

- [ ] **Step 1: Write failing global-read and mutation tests**

```ts
it("returns global counts without an organization input", async () => {
  await getSystemOverview(repository);
  expect(repository.countSchools).toHaveBeenCalledWith();
  expect(repository.countPeopleByRole).toHaveBeenCalledWith();
});

it("rejects deleting a System Admin identity", async () => {
  repository.findApprovedDeletion.mockResolvedValue({
    id: "d1", userId: "admin-2", platformRole: "system_admin", email: "admin@example.com",
  });
  await expect(completeAccountDeletion(repository, actor, input)).resolves.toEqual({
    ok: false, code: "system_admin_protected",
  });
});
```

- [ ] **Step 2: Run focused admin service tests and confirm failure**

Run: `pnpm --filter @lingualoop/web test -- src/features/admin/overview-service.test.ts src/features/admin/catalog-service.test.ts src/features/admin/service.test.ts`
Expected: FAIL because the global repositories and protected result code do not exist.

- [ ] **Step 3: Implement pure service contracts before Prisma adapters**

Use explicit inputs and outputs. Pagination limits are clamped to 1–50. Relationship rows are shaped as:

```ts
interface AdminRelationshipRow {
  membershipId: string;
  schoolId: string;
  schoolName: string;
  classId: string;
  className: string;
  teacherId: string | null;
  teacherName: string | null;
  studentId: string;
  studentName: string;
  status: "active" | "invited" | "suspended" | "removed";
}
```

- [ ] **Step 4: Implement Prisma adapters with no implicit active-org filter**

Global list queries may cross schools only because their calling pages/actions already hold `SystemAdminSessionUser`. Mutations accept target IDs, re-fetch their school/class relationships in the repository, and append an audit event containing only identifiers, prior state, and next state.

- [ ] **Step 5: Remove `AdminScope.systemAdmin` and email/environment authorization**

Delete the Boolean from interfaces, call sites, and tests. Replace every admin server action guard with `requireSystemAdmin()`. The action layer passes `actor.id`; services never accept a caller-controlled privilege Boolean.

- [ ] **Step 6: Run focused service tests**

Run: `pnpm --filter @lingualoop/web test -- src/features/admin/overview-service.test.ts src/features/admin/catalog-service.test.ts src/features/admin/service.test.ts`
Expected: PASS for global reads, cursor behavior, target validation, audit calls, self-change protection, and System Admin deletion protection.

---

### Task 5: Build the dedicated System Admin shell and overview

**Files:**
- Create: `apps/web/src/components/system-admin-shell.tsx`
- Create: `apps/web/src/components/system-admin-shell.test.tsx`
- Modify: `apps/web/src/app/admin/layout.tsx`
- Modify: `apps/web/src/app/admin/page.tsx`
- Modify: `apps/web/src/app/account/layout.tsx`
- Modify: `apps/web/src/app/notifications/page.tsx`
- Modify: `apps/web/src/components/icon.tsx`

**Interfaces:**
- Consumes: `SystemAdminSessionUser`, global unread notification count, and `SystemAdminOverview`.
- Produces: dedicated responsive navigation with Overview, Schools, Classes, People, Access, and Operations.

- [ ] **Step 1: Write failing shell tests**

```tsx
render(<SystemAdminShell user={admin} unreadNotificationCount={2}><div>Content</div></SystemAdminShell>);
expect(screen.getByText("System Admin")).toBeVisible();
expect(screen.getByRole("link", { name: "Schools" })).toBeVisible();
expect(screen.queryByText("Teacher portal")).not.toBeInTheDocument();
expect(screen.queryByText("Current class")).not.toBeInTheDocument();
expect(screen.getByRole("button", { name: "Open account menu" })).toBeVisible();
```

- [ ] **Step 2: Run the shell test and confirm failure**

Run: `pnpm --filter @lingualoop/web test -- src/components/system-admin-shell.test.tsx`
Expected: FAIL because the component does not exist.

- [ ] **Step 3: Implement the shell using existing accessible interaction patterns**

Reuse the account menu, notifications, logout action, 44px targets, focus trap, Escape handling, scroll lock, and mobile More drawer behavior from `Shell`, but supply a System Admin-specific navigation array and omit class context.

- [ ] **Step 4: Replace the admin layout and overview**

`admin/layout.tsx` calls `requireSystemAdmin()` and no longer queries `classGroup`. `admin/page.tsx` renders linked global counts and attention cards from `getSystemOverview`. Account and Notifications detect `platformRole === "system_admin"`, render the System Admin shell without class context, and keep user-owned notifications available; teacher/student behavior remains unchanged. When `membershipCount > 0`, the System Admin account menu includes **Switch to a class perspective**, linking to `/choose-class`; the seed admin does not require a membership.

- [ ] **Step 5: Run shell, overview, lint, and type checks**

Run:

```powershell
pnpm --filter @lingualoop/web test -- src/components/system-admin-shell.test.tsx src/features/admin/overview-service.test.ts
pnpm --filter @lingualoop/web lint
cd apps/web
.\node_modules\.bin\tsc.cmd --noEmit
```

Expected: PASS with no Teacher portal or Current class in the admin DOM.

---

### Task 6: Implement global Schools, Classes, People, and Relationships

**Files:**
- Create: `apps/web/src/app/admin/schools/page.tsx`
- Create: `apps/web/src/app/admin/schools/[id]/page.tsx`
- Modify: `apps/web/src/app/admin/organizations/page.tsx`
- Modify: `apps/web/src/app/admin/classes/page.tsx`
- Create: `apps/web/src/app/admin/classes/[id]/page.tsx`
- Modify: `apps/web/src/app/admin/users/page.tsx`
- Create: `apps/web/src/app/admin/users/[id]/page.tsx`
- Create: `apps/web/src/app/admin/relationships/page.tsx`
- Create: `apps/web/src/features/admin/catalog-view.tsx`
- Create: `apps/web/src/features/admin/catalog-view.test.tsx`

**Interfaces:**
- Consumes: catalog service read models from Task 4.
- Produces: global search/filter URLs and detail links.
- Produces: visible `Teacher -> Class -> Student` relationship presentation.

- [ ] **Step 1: Write failing component tests for relationship clarity**

```tsx
render(<RelationshipList items={[relationship]} />);
expect(screen.getByText("Nancy Okafor")).toBeVisible();
expect(screen.getByText("Morning Cohort")).toBeVisible();
expect(screen.getByText("Ahmed K.")).toBeVisible();
expect(screen.getByText("Teacher → Class → Student")).toBeVisible();
```

- [ ] **Step 2: Run the catalog component/service tests and confirm failure**

Run: `pnpm --filter @lingualoop/web test -- src/features/admin/catalog-service.test.ts src/features/admin/catalog-view.test.tsx`
Expected: FAIL on missing views/details.

- [ ] **Step 3: Implement global list screens**

Each screen uses labeled GET filters, cursor pagination, responsive cards at narrow widths, and neutral empty states. The People screen filters `teacher` and `student` based on class memberships; `platformRole` appears as a separate System Admin badge.

- [ ] **Step 4: Implement detail screens**

School detail shows classes and people. Class detail shows school, term, level, primary teacher, teacher memberships, student memberships/status, requests/invitations, and content counts without answer/submission content. Person detail shows all class-mediated relationships and offers read-only preview only for active learner/teacher memberships.

- [ ] **Step 5: Add audited school/class/membership actions**

Forms call Task 4 actions, use confirmation for suspension/removal, preserve filters on errors, and display `role=status` or `role=alert` results. Membership role options are only Learner and Teacher.

- [ ] **Step 6: Run focused tests and verify responsive markup**

Run: `pnpm --filter @lingualoop/web test -- src/features/admin/catalog-service.test.ts src/features/admin/catalog-view.test.tsx src/features/admin/service.test.ts`
Expected: PASS with no class-admin role option and no organization-scoped result truncation.

---

### Task 7: Consolidate Access and Operations under System Admin authorization

**Files:**
- Create: `apps/web/src/app/admin/access/page.tsx`
- Create: `apps/web/src/app/admin/operations/page.tsx`
- Modify: `apps/web/src/app/admin/account-requests/page.tsx`
- Modify: `apps/web/src/app/admin/invitations/page.tsx`
- Modify: `apps/web/src/app/admin/audit/page.tsx`
- Modify: `apps/web/src/app/admin/ai-usage/page.tsx`
- Modify: `apps/web/src/app/admin/development-outbox/page.tsx`
- Modify: `apps/web/src/features/admin/actions.ts`
- Modify: `apps/web/src/components/source-safety.test.ts`

**Interfaces:**
- Consumes: `requireSystemAdmin()` and protected admin services from Tasks 2 and 4.
- Produces: global Access/Operations hubs and removes all email/environment authorization.

- [ ] **Step 1: Write source-safety and action tests**

```ts
const adminSources = adminSourcePaths
  .map((path) => readFileSync(path, "utf8"))
  .join("\n");

expect(adminSources).not.toMatch(/admin@lingualoop\.dev.*systemAdmin|NODE_ENV.*systemAdmin/);
expect(adminSources).not.toMatch(/systemAdmin:\s*(true|false)/);

const authActions = readFileSync(join(process.cwd(), "src/features/auth/actions.ts"), "utf8");
const adminService = readFileSync(join(process.cwd(), "src/features/admin/service.ts"), "utf8");
expect(authActions).not.toMatch(/role:\s*PUBLIC_REGISTRATION_ROLE/);
expect(adminService).not.toMatch(/name:\s*"Deleted user"[\s\S]{0,300}role:\s*"learner"/);
```

Add action tests proving foreign-school IDs are valid for System Admin only after server-side lookup and that deletion of `platformRole = "system_admin"` returns `system_admin_protected`. Update the anonymization repository so `prisma.user.update` no longer writes the inert legacy `role` field.

- [ ] **Step 2: Run focused tests and confirm current email/Boolean checks fail**

Run: `pnpm --filter @lingualoop/web test -- src/features/admin/service.test.ts src/components/source-safety.test.ts`
Expected: FAIL while AI usage/outbox still compare the seeded email and actions still pass `systemAdmin: false`.

- [ ] **Step 3: Implement the Access hub**

Display global counts and links for join requests, invitations, suspended memberships, and account requests. Existing detail pages become globally queried, System Admin-guarded pages.

- [ ] **Step 4: Implement the Operations hub**

Link Audit, AI usage, and Development outbox. AI usage becomes available solely through `requireSystemAdmin()`; prompts and learner text stay excluded. Audit supports school/action filters and safe metadata redaction.

- [ ] **Step 5: Enforce protected deletion at approval and completion**

Both steps re-fetch the target user's current `platformRole`. Return a clear protected result before writing review/completion state or audit events.

- [ ] **Step 6: Run focused tests**

Run: `pnpm --filter @lingualoop/web test -- src/features/admin/service.test.ts src/components/source-safety.test.ts`
Expected: PASS and residual search finds no email/environment/Boolean admin authorization.

---

### Task 8: Implement sanitized read-only role previews

**Files:**
- Create: `apps/web/src/features/admin/preview-service.ts`
- Create: `apps/web/src/features/admin/preview-service.test.ts`
- Create: `apps/web/src/features/admin/admin-preview.tsx`
- Create: `apps/web/src/features/admin/admin-preview.test.tsx`
- Create: `apps/web/src/app/admin/preview/[membershipId]/page.tsx`

**Interfaces:**
- Produces: `getAdminPreview(repository, { membershipId, actorId, now }): Promise<AdminPreviewResult>`.
- Produces: discriminated `TeacherPreview` and `StudentPreview` containing sanitized summary data only.
- Consumes: pure progress/status builders where they exist; never consumes class-scoped actions.

- [ ] **Step 1: Write failing privacy and interaction tests**

```ts
it("returns a sanitized student projection", async () => {
  const result = await getAdminPreview(repository, input);
  expect(result).toMatchObject({ ok: true, preview: { kind: "student", className: "Morning Cohort" } });
  expect(JSON.stringify(result)).not.toMatch(/message|teacherNote|recording|answerKey|promptText/);
  expect(repository.appendAudit).toHaveBeenCalledWith(expect.objectContaining({ action: "admin.preview_opened" }));
});

render(<AdminPreview preview={preview} returnHref="/admin/users/u1" />);
expect(screen.getByRole("status")).toHaveTextContent("Read-only preview");
expect(screen.queryByRole("button", { name: /save|submit|assign|message/i })).not.toBeInTheDocument();
```

- [ ] **Step 2: Run focused preview tests and confirm failure**

Run: `pnpm --filter @lingualoop/web test -- src/features/admin/preview-service.test.ts src/features/admin/admin-preview.test.tsx`
Expected: FAIL because preview contracts do not exist.

- [ ] **Step 3: Implement the System Admin-only projection repository**

Load the selected active Teacher or Student membership plus school/class labels and aggregate counts. Reject legacy `admin`, missing, suspended, removed, or foreign-role records with neutral `not_found`/`unsupported_role` results. Append a safe preview audit record.

- [ ] **Step 4: Implement dedicated preview components and route**

Render a persistent read-only banner, identity/class labels, role-appropriate summary cards, and an Exit preview link. Do not mount `Shell`, teacher/student layouts, forms, or server-action components.

- [ ] **Step 5: Run focused privacy and UI tests**

Run: `pnpm --filter @lingualoop/web test -- src/features/admin/preview-service.test.ts src/features/admin/admin-preview.test.tsx`
Expected: PASS with no forbidden fields or mutation controls.

---

### Task 9: Rewrite browser contracts and run the complete release gate

**Files:**
- Modify: `apps/web/e2e/admin.spec.ts`
- Modify: `apps/web/e2e/auth.spec.ts`
- Modify: `apps/web/e2e/accessibility.spec.ts`
- Modify: `apps/web/e2e/visual-review.mjs`
- Modify: `docs/reviews/implementation/requirements-matrix.md`
- Modify: `docs/reviews/implementation/ux-remediation-matrix.md`

**Interfaces:**
- Consumes: all previous tasks.
- Produces: executable evidence for three perspectives, global scope, class isolation, preview privacy, responsive behavior, and accessibility.

- [ ] **Step 1: Replace obsolete admin E2E expectations**

Test these exact behaviors:

```ts
test("System Admin is a visible third development perspective", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByText("System Admin: admin@lingualoop.dev · password123")).toBeVisible();
});

test("System Admin lands on global overview without a class", async ({ page }) => {
  await login(page, "admin@lingualoop.dev", "password123");
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: "System overview" })).toBeVisible();
  await expect(page.getByText("Current class")).toHaveCount(0);
});

test("System Admin cannot enter class perspectives without a selected class role", async ({ page }) => {
  await login(page, "admin@lingualoop.dev", "password123");
  for (const path of ["/teach", "/app"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/no-access$/);
  }
});

test("System Admin sees teacher-class-student relationships globally", async ({ page }) => {
  await login(page, "admin@lingualoop.dev", "password123");
  await page.goto("/admin/relationships");
  await expect(page.getByText("Teacher → Class → Student")).toBeVisible();
  await expect(page.getByText("Nancy Okafor")).toBeVisible();
  await expect(page.getByText("Morning Cohort")).toBeVisible();
  await expect(page.getByText("Ahmed K.")).toBeVisible();
});

test("teacher and student cannot enter system administration", async ({ page }) => {
  for (const email of ["nancy@lingualoop.dev", "ahmed@lingualoop.dev"]) {
    await login(page, email, "password123");
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/no-access$/);
    await page.context().clearCookies();
  }
});

test("read-only preview has no mutation controls and exits safely", async ({ page }) => {
  await login(page, "admin@lingualoop.dev", "password123");
  await page.goto("/admin/users");
  await page.getByRole("link", { name: /Ahmed K\./ }).click();
  await page.getByRole("link", { name: "View as Student" }).click();
  await expect(page.getByRole("status")).toContainText("Read-only preview");
  await expect(page.getByRole("button", { name: /save|submit|assign|message/i })).toHaveCount(0);
  await page.getByRole("link", { name: "Exit preview" }).click();
  await expect(page).toHaveURL(/\/admin\/users\//);
});
```

Rewrite `auth.spec.ts` rather than preserving its old tenant-admin fixture: remove creation of `role: "admin"` memberships and replace “administrator statistics exclude another organization” with a global System Admin assertion that two seeded/temporary schools are both visible. Keep the Teacher-to-`/admin` denial, add Student-to-`/admin` denial, and assert a plain user whose inert `User.role` value is `admin` receives no System Admin access.

- [ ] **Step 2: Add accessibility and viewport coverage**

Run axe on login, admin overview, people, class detail, relationships, and preview. Extend visual review to 1440px, 1024px, 390px, and 320px; require zero horizontal overflow and inspect generated screenshots.

- [ ] **Step 3: Run focused unit/component/schema suites**

Run:

```powershell
pnpm --filter @lingualoop/db test -- src/system-admin-schema.test.ts src/system-admin-remediation.test.ts
pnpm --filter @lingualoop/web test -- src/lib/platform-access.test.ts src/lib/membership-access.test.ts src/features/auth/actions.test.ts src/features/auth/demo-accounts.test.ts src/features/admin src/components/system-admin-shell.test.tsx
```

Expected: all focused tests pass.

- [ ] **Step 4: Run repository quality gates**

Run:

```powershell
pnpm lint
pnpm test
$env:SESSION_SECRET='build-only-session-secret-0123456789abcdef'
$env:CLASS_CODE_PEPPER='build-only-class-code-pepper-0123456789abcdef'
$env:APP_URL='http://localhost:3000'
pnpm build
```

Expected: lint, all tests, type checks, and the complete Next.js production build pass.

- [ ] **Step 5: Run isolated Playwright, axe, and visual review**

Run the full Playwright suite against its configured fresh seed and non-reused server, followed by `node e2e/visual-review.mjs`. Expected: all journeys pass, axe reports zero serious/critical violations, and every target viewport reports zero horizontal overflow.

- [ ] **Step 6: Run residual security and compatibility searches**

Run:

```powershell
rg -n 'admin@lingualoop\.dev|NODE_ENV.*admin|systemAdmin:\s*(true|false)' apps/web/src
rg -n 'role:\s*"admin"|requireRole\([^)]*admin|\["teacher",\s*"admin"\]' apps/web/src packages/types packages/db/prisma/seed.ts
rg -n 'role:\s*PUBLIC_REGISTRATION_ROLE' apps/web/src/features/auth/actions.ts
rg -n -U 'name:\s*"Deleted user"[\s\S]{0,300}role:\s*"learner"' apps/web/src/features/admin/service.ts
pnpm --filter @lingualoop/db db:remediate-system-admin -- --check
git diff --check
```

Expected: no authorization hits, no unresolved legacy class-admin membership, and no diff-format errors. The demo account string may remain only in non-production demo metadata, seed data, and tests.

- [ ] **Step 7: Update evidence documents and run the app locally**

Record actual counts only after the gates complete. Start the development server on port 3000, confirm `/login` returns HTTP 200, and verify the three demo accounts are visible. Do not commit or stage changes.

---

## Execution strategy

Use **Inline Execution** with `superpowers:executing-plans` because the user requested implementation directly in the current `master` working tree and did not request subagent task execution. Execute Tasks 1–9 in order with a review checkpoint after each task. Before Task 1, run the plan through Claude CLI and incorporate only repository-verified feedback.

Before schema work or production builds, stop only a verified LinguaLoop development process listening on port 3000 so concurrent writes cannot corrupt `.next`. Restart the development server and verify HTTP 200 only after all release gates complete.
