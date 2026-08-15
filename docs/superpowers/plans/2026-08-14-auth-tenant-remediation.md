# Authentication and Tenant Boundary Remediation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make registration non-privileged, session signing fail closed in production, and every learner/teacher/admin request depend on a concrete tenant membership.

**Architecture:** Keep the signed-cookie mechanism for this remediation, but centralize secret validation and membership selection. `getSessionUser()` resolves identity for routing; `requireRole()` and `requireTeachingContext()` resolve a real membership and return a tenant-scoped user. Public registration always creates a learner, and membershipless identities render a stable no-access page.

**Tech Stack:** Next.js 15 App Router, TypeScript, Zod, Prisma 6, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-08-14-security-assessment-remediation-design.md`

**Prerequisites:** None. Execute this plan before the assessment and quality plans.

## Global Constraints

- `User.role` is non-authoritative; only `Membership.role` grants access.
- Production requires `SESSION_SECRET` with at least 32 characters.
- Missing membership context must deny access and must never become an omitted Prisma filter.
- Public registration creates learners only.
- Stateless-session revocation and durable rate limiting remain explicit pre-production follow-ups.
- Do not commit, push, or open a pull request unless the user explicitly asks.

---

### Task 1: Fail-closed session-secret resolution

**Files:**
- Create: `apps/web/src/lib/session-secret.ts`
- Create: `apps/web/src/lib/session-secret.test.ts`
- Modify: `apps/web/src/lib/session-token.ts`
- Modify: `apps/web/src/lib/env.ts`
- Modify: `apps/web/vitest.config.ts`

**Interfaces:**
- Produces: `resolveSessionSecret(source?: SessionSecretSource): string`
- Consumes: `process.env.NODE_ENV`, `process.env.SESSION_SECRET`

- [ ] **Step 1: Write failing secret-policy tests**

```ts
describe("resolveSessionSecret", () => {
  it("rejects a missing production secret", () => {
    expect(() => resolveSessionSecret({ NODE_ENV: "production" })).toThrow(/SESSION_SECRET/);
  });

  it("rejects a short production secret", () => {
    expect(() => resolveSessionSecret({ NODE_ENV: "production", SESSION_SECRET: "too-short" })).toThrow(/32/);
  });

  it("allows the deterministic fallback only outside production", () => {
    expect(resolveSessionSecret({ NODE_ENV: "test" })).toBe(DEVELOPMENT_SECRET);
  });
});
```

- [ ] **Step 2: Run the focused test and observe the missing-module failure**

Run: `pnpm --filter @lingualoop/web test -- src/lib/session-secret.test.ts`

Expected: FAIL because `session-secret.ts` does not exist.

- [ ] **Step 3: Implement the runtime-neutral resolver**

```ts
export interface SessionSecretSource {
  NODE_ENV?: string;
  SESSION_SECRET?: string;
}

export const DEVELOPMENT_SECRET = "dev-secret-change-me-0123456789abcdef";

export function resolveSessionSecret(source: SessionSecretSource = process.env): string {
  const secret = source.SESSION_SECRET;
  if (source.NODE_ENV === "production") {
    if (!secret || secret.length < 32) {
      throw new Error("SESSION_SECRET must contain at least 32 characters in production.");
    }
    return secret;
  }
  return secret ?? DEVELOPMENT_SECRET;
}
```

Copy `DEVELOPMENT_SECRET` byte-for-byte from the current fallback in `session-token.ts`. Update `session-token.ts` to call `resolveSessionSecret()` inside `secretKey()`. Change `env.ts` so `SESSION_SECRET` is optional at parse time but refined to 32+ characters when `NODE_ENV === "production"`; remove its independent default. Add a Vite alias mapping `@` to `apps/web/src` in `vitest.config.ts` so later server-module authorization tests can mock existing absolute imports.

- [ ] **Step 4: Run session tests**

Run: `pnpm --filter @lingualoop/web test -- src/lib/session-secret.test.ts src/lib/session-token.test.ts`

Expected: both files PASS.

---

### Task 2: Remove role elevation from public registration

**Files:**
- Create: `apps/web/src/features/auth/registration.ts`
- Create: `apps/web/src/features/auth/registration.test.ts`
- Create: `apps/web/src/features/auth/actions.test.ts`
- Modify: `apps/web/src/features/auth/actions.ts`
- Modify: `apps/web/src/features/auth/forms.tsx`

**Interfaces:**
- Produces: `parsePublicRegistration(formData: FormData): PublicRegistrationInput | null`
- Produces: `PUBLIC_REGISTRATION_ROLE` equal to `"learner"`

- [ ] **Step 1: Write failing registration-policy tests**

```ts
it("never promotes a public role field", () => {
  const data = new FormData();
  data.set("name", "New User");
  data.set("email", "new@example.com");
  data.set("password", "password123");
  data.set("role", "teacher");

  expect(parsePublicRegistration(data)).toEqual({
    name: "New User",
    email: "new@example.com",
    password: "password123",
  });
  expect(PUBLIC_REGISTRATION_ROLE).toBe("learner");
});

it.each([
  { existingUser: null, passwordValid: false },
  { existingUser: { id: "u1", passwordHash: "hash" }, passwordValid: false },
])("returns the same generic login error", async ({ existingUser, passwordValid }) => {
  mockedFindUnique.mockResolvedValue(existingUser);
  mockedVerifyPassword.mockResolvedValue(passwordValid);
  expect(await loginAction(validLoginForm())).toEqual({
    ok: false,
    error: "Invalid email or password.",
  });
});
```

- [ ] **Step 2: Run the test and observe the missing-module failure**

Run: `pnpm --filter @lingualoop/web test -- src/features/auth/registration.test.ts src/features/auth/actions.test.ts`

Expected: FAIL because the parser does not exist.

- [ ] **Step 3: Implement the parser and use it in the server action**

The parser's Zod schema contains only `name`, `email`, and `password`. `registerAction()` always writes `User.role = PUBLIC_REGISTRATION_ROLE` and, when the seeded demo class exists, always writes a learner membership. Replace both nonexistent-user and wrong-password login responses with `"Invalid email or password."`.

Remove the learner/teacher selector and hidden `role` input from `RegisterForm`; replace it with copy explaining that teacher accounts are provisioned by an administrator.

- [ ] **Step 4: Run the focused test and type-check through the production build later**

Run: `pnpm --filter @lingualoop/web test -- src/features/auth/registration.test.ts src/features/auth/actions.test.ts`

Expected: PASS.

---

### Task 3: Resolve membership roles deterministically

**Files:**
- Create: `apps/web/src/lib/membership-access.ts`
- Create: `apps/web/src/lib/membership-access.test.ts`
- Modify: `packages/types/src/index.ts`
- Modify: `apps/web/src/lib/auth.ts`
- Create: `apps/web/src/app/no-access/page.tsx`
- Modify: `apps/web/src/app/page.tsx`
- Modify: `apps/web/src/app/app/layout.tsx`
- Modify: `apps/web/src/app/teach/layout.tsx`
- Modify: `apps/web/src/app/admin/layout.tsx`
- Modify: `apps/web/src/app/(auth)/login/page.tsx`
- Modify: `apps/web/src/app/(auth)/register/page.tsx`
- Modify: `apps/web/src/app/app/page.tsx`
- Modify: `apps/web/src/app/app/capture/page.tsx`
- Modify: `apps/web/src/app/app/lessons/page.tsx`
- Modify: `apps/web/src/app/app/lessons/[id]/page.tsx`
- Modify: `apps/web/src/app/app/progress/page.tsx`
- Modify: `apps/web/src/app/app/settings/page.tsx`
- Modify: `apps/web/src/app/app/tests/[id]/page.tsx`
- Modify: `apps/web/src/features/student/actions.ts`
- Modify: `apps/web/src/features/student/settings-actions.ts`

**Interfaces:**
- Produces: `selectMembership(memberships, allowedRoles): MembershipAccess | null`
- Produces: `requireRole(...roles): Promise<ScopedSessionUser>`
- Changes: `SessionUser.role` to `Role | null`
- Adds: `ScopedSessionUser` with non-null `role`, `orgId`, `classGroupId`, and `membershipId`

- [ ] **Step 1: Write failing deterministic-selection tests**

```ts
it("uses explicit role priority instead of lexicographic ordering", () => {
  const selected = selectMembership(
    [
      { id: "m2", role: "teacher", classGroupId: "c2", orgId: "o2" },
      { id: "m1", role: "admin", classGroupId: "c1", orgId: "o1" },
    ],
    ["teacher", "admin"],
  );
  expect(selected?.id).toBe("m1");
});

it("returns null when User.role is privileged but no membership is allowed", () => {
  expect(selectMembership([], ["teacher", "admin"])).toBeNull();
});
```

- [ ] **Step 2: Run the focused test and observe failure**

Run: `pnpm --filter @lingualoop/web test -- src/lib/membership-access.test.ts`

Expected: FAIL because the selector does not exist.

- [ ] **Step 3: Implement pure role selection**

Use the explicit rank `{ admin: 0, teacher: 1, learner: 2 }`, then membership ID as the stable tie-breaker. Filter to allowed roles before sorting.

- [ ] **Step 4: Refactor authentication to use membership access**

Fetch memberships with `classGroup: { select: { orgId: true } }` in one query. `getSessionUser()` derives its primary role/capabilities only from those rows. `requireRole()` selects a matching membership, redirects unauthenticated users to `/login`, redirects membershipless/forbidden users to `/no-access`, and returns a copied user scoped to that membership.

`/app` requires `learner`; `/teach` requires `teacher` or `admin`; `/admin` requires `admin`. Root/auth-page routing sends a membershipless authenticated identity to `/no-access`. Replace page/action calls to `requireUser()` with `requireRole("learner")` throughout learner routes so a child page cannot independently recover the wrong primary class after its layout was authorized.

- [ ] **Step 5: Add the no-access state**

Render a server page with an explanation and a form bound to `logoutAction`; it must not query tenant data.

- [ ] **Step 6: Update every nullable role consumer and type-check immediately**

Run `rg -n "SessionUser|\.role" apps/web/src packages --glob '*.ts' --glob '*.tsx'`, update shell/navigation/page consumers so `null` renders or redirects safely, then run `pnpm --filter @lingualoop/web exec tsc --noEmit`.

Expected: TypeScript exits 0 before tenant page refactoring begins.

- [ ] **Step 7: Run authentication and membership tests**

Run: `pnpm --filter @lingualoop/web test -- src/lib/membership-access.test.ts src/lib/session-token.test.ts`

Expected: PASS.

---

### Task 4: Scope teacher and administrator data through one context

**Files:**
- Modify: `apps/web/src/features/teacher/actions.ts`
- Modify: `apps/web/src/lib/auth.ts`
- Modify: `apps/web/src/lib/membership-access.ts`
- Modify: `apps/web/src/lib/membership-access.test.ts`
- Modify: `apps/web/src/app/teach/page.tsx`
- Modify: `apps/web/src/app/teach/levels/page.tsx`
- Modify: `apps/web/src/app/teach/items/page.tsx`
- Modify: `apps/web/src/app/teach/lessons/page.tsx`
- Modify: `apps/web/src/app/teach/tests/page.tsx`
- Modify: `apps/web/src/app/teach/settings/page.tsx`
- Modify: `apps/web/src/app/admin/page.tsx`

**Interfaces:**
- Produces: `resolveTeachingScope(memberships): TeachingScopeResult`
- Produces: `requireTeachingContext(): Promise<ScopedSessionUser>`
- Consumes: `requireTeachingContext()` and scoped `user.classGroupId`/`user.orgId`
- Produces: no Prisma query whose tenant discriminator can be `undefined`

- [ ] **Step 1: Add a static regression test for omitted tenant filters**

Create a pure scope test before changing page queries:

```ts
expect(resolveTeachingScope([])).toEqual({ ok: false, code: "forbidden" });
expect(resolveTeachingScope([teacherMembership])).toEqual({
  ok: true,
  membershipId: "m1",
  classGroupId: "c1",
  orgId: "o1",
  role: "teacher",
});
```

- [ ] **Step 2: Run the test and observe the missing behavior**

Run: `pnpm --filter @lingualoop/web test -- src/lib/membership-access.test.ts`

Expected: FAIL because `resolveTeachingScope` does not exist.

- [ ] **Step 3: Implement the teaching scope and adapter**

Implement `resolveTeachingScope()` through the deterministic selector from Task 3. Make `requireTeachingContext()` resolve the session, delegate to the pure helper, and redirect forbidden/membershipless users to `/no-access`.

- [ ] **Step 4: Replace repeated teacher membership lookups**

Every teacher mutation uses the already scoped `classGroupId` and `orgId`; delete `findFirst({ where: { userId } })` membership selection. The dashboard roster uses `{ classGroupId: user.classGroupId, role: "learner" }` with no nullish fallback.

Teacher lesson/test/item index reads remain author-scoped and additionally use `orgId` where organization ownership matters.

- [ ] **Step 5: Scope the admin overview to the active organization**

Count classes, lessons, and tests by `user.orgId`. Count users with `memberships.some.classGroup.orgId = user.orgId`. Omit the global AI-job statistic because `AiJobLog` currently has no tenant key; do not present a global metric to a tenant administrator.

- [ ] **Step 6: Run focused tests**

Run: `pnpm --filter @lingualoop/web test -- src/lib/membership-access.test.ts`

Expected: PASS.

---

### Task 5: Enforce progress privacy and teacher-only AI

**Files:**
- Create: `apps/web/src/features/teacher/roster-view.ts`
- Create: `apps/web/src/features/teacher/roster-view.test.ts`
- Create: `apps/web/src/features/teacher/actions.test.ts`
- Modify: `apps/web/src/app/teach/page.tsx`
- Modify: `apps/web/src/features/teacher/actions.ts`

**Interfaces:**
- Produces: `toRosterView(user): TeacherRosterView`
- Consumes: `requireTeachingContext()` in `aiSuggestAction`

- [ ] **Step 1: Write failing privacy tests**

```ts
it("hides progress when teacher visibility is disabled", () => {
  const view = toRosterView({
    id: "u1",
    name: "Learner",
    email: "learner@example.com",
    teacherVisibility: false,
    cefrOverrides: [{ skill: "Reading", level: "B2" }],
  });
  expect(view.progressVisible).toBe(false);
  expect(view.cefrOverrides).toEqual([]);
});
```

- [ ] **Step 2: Run the test and observe failure**

Run: `pnpm --filter @lingualoop/web test -- src/features/teacher/roster-view.test.ts`

Expected: FAIL because the mapper does not exist.

- [ ] **Step 3: Implement the roster mapper and UI state**

Select `teacherVisibility` in the roster query, map database users before rendering, and show `Progress hidden by learner` instead of a fallback level when visibility is false.

- [ ] **Step 4: Require teaching context for AI preparation**

Replace `await requireUser()` in `aiSuggestAction()` with `await requireTeachingContext()` before calling the AI package.

- [ ] **Step 5: Add a server-action authorization test**

Mock `requireTeachingContext()` to reject a learner/membershipless caller and mock `suggestLessonContent()`. Assert `aiSuggestAction()` rejects before the AI mock is invoked; add the allowed case and assert context resolution occurs before invocation.

- [ ] **Step 6: Run privacy and access tests**

Run: `pnpm --filter @lingualoop/web test -- src/features/teacher/roster-view.test.ts src/features/teacher/actions.test.ts src/lib/membership-access.test.ts`

Expected: PASS.

---

### Task 6: Verify authentication and tenant boundaries end-to-end

**Files:**
- Modify: `apps/web/e2e/student.spec.ts`
- Modify: `apps/web/e2e/teacher.spec.ts`
- Modify: `apps/web/e2e/admin.spec.ts`
- Create: `apps/web/e2e/auth.spec.ts`

**Interfaces:**
- Consumes: public learner registration and role-scoped layouts
- Produces: browser evidence for no public teacher creation and membership-only routing

- [ ] **Step 1: Add E2E cases**

Cover that public registration offers no teacher role and the created account lands in `/app`, not `/teach`. The focused parser test already proves a forged `role=teacher` payload cannot elevate the server-side role. Generate every test identity with `testInfo.workerIndex`, `testInfo.repeatEachIndex`, and a timestamp so repeated runs cannot collide. Cover learner denial from `/teach`, teacher denial from `/admin`, and a membershipless user created directly through Prisma setup reaching `/no-access`; remove only that generated user during teardown. Create a uniquely named second-organization fixture before asserting tenant-admin counts so the test proves foreign organization rows are excluded rather than merely checking the seeded single-organization result.

- [ ] **Step 2: Run the auth E2E file against the built app**

Run: `pnpm --filter @lingualoop/web exec playwright test e2e/auth.spec.ts`

Expected: all auth cases PASS.

- [ ] **Step 3: Run the complete deterministic gate for this plan**

Run:

```text
pnpm test
pnpm build
pnpm --filter @lingualoop/web e2e
```

Expected: unit tests and build pass; any pre-existing assessment selector failure is recorded for the assessment/quality plans rather than misreported as an auth regression.
