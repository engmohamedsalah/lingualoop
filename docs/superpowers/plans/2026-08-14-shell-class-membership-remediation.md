# Shell and Class Membership Remediation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make organization/class context explicit and deliver approval-first learner join requests, teacher add/invite controls, workspace selection, header notifications, account access, and logout.

**Architecture:** Extend tenancy with lifecycle-aware memberships, hashed class invitations, and learner join requests. Keep domain decisions in scoped services; server actions only parse input and invoke those services. Add an explicit active-membership claim to the signed session now, while preserving a clean migration boundary for database-backed revocable sessions in the account/admin plan.

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript, Prisma/SQLite, Zod, Vitest, React Testing Library, Playwright.

**Spec:** `docs/superpowers/specs/2026-08-14-product-completeness-remediation-design.md`

## Global Constraints

- Public learner code entry creates a pending request; it never creates an active membership directly.
- Teacher exact-email add may activate an existing learner; an unknown email creates a targeted invitation without revealing account existence to unauthorized callers.
- Every class, request, invite, membership, and notification query is constrained by the signed-in actor’s organization and class.
- Class/invite/recovery tokens are normalized and hashed before storage; plaintext secrets appear only at creation time.
- Existing seeded users keep working after the additive migration.
- Replace remote icon-font dependence with local SVG components; do not add a runtime CDN dependency.
- Do not commit, push, or open a PR unless the user explicitly authorizes it. Task checkpoints remain uncommitted.

---

## File map

- `packages/db/prisma/schema.prisma`: membership lifecycle, primary instructor, join request, and invitation persistence.
- `packages/db/prisma/seed.ts`: idempotent primary-instructor and active-membership seed data.
- `packages/types/src/index.ts`: workspace, join, invite, request, and notification contracts.
- `apps/web/src/lib/session-token.ts`: active-membership claim signing and parsing.
- `apps/web/src/lib/auth.ts`: explicit active-workspace resolution.
- `apps/web/src/features/workspaces/service.ts`: workspace listing and selection policy.
- `apps/web/src/features/workspaces/actions.ts`: selection action and session rotation.
- `apps/web/src/features/classes/membership-service.ts`: class preview, request, approval, add, invite, revoke, suspend, and remove policies.
- `apps/web/src/features/classes/actions.ts`: validated class lifecycle server actions.
- `apps/web/src/features/notifications/service.ts`: typed notification creation and unread queries.
- `apps/web/src/components/icon.tsx`: local SVG icon registry.
- `apps/web/src/components/shell.tsx`: class context, user menu, notification trigger, and accessible mobile navigation.
- `apps/web/src/app/workspaces/page.tsx`: explicit membership chooser.
- `apps/web/src/app/join/page.tsx`: class-code entry.
- `apps/web/src/app/join/[code]/page.tsx`: privacy-safe class preview and request confirmation.
- `apps/web/src/app/invite/[token]/page.tsx`: privacy-safe, email-bound invitation acceptance and recovery.
- `apps/web/src/app/teach/classes/page.tsx`: class management index.
- `apps/web/src/app/teach/classes/[id]/page.tsx`: class settings, requests, additions, and invitations.
- `apps/web/src/app/app/class/page.tsx`: learner class and request status.

### Task 1: Add class-lifecycle persistence and contracts

**Files:**
- Modify: `packages/db/prisma/schema.prisma`
- Modify: `packages/db/prisma/seed.ts`
- Modify: `packages/db/src/index.ts`
- Modify: `packages/types/src/index.ts`
- Modify: `apps/web/src/lib/env.ts`
- Modify: `apps/web/.env.example`
- Create: `packages/db/src/class-code.ts`
- Create: `packages/db/src/class-code.test.ts`
- Create: `packages/db/src/class-lifecycle-schema.test.ts`

**Interfaces:**
- Produces: `MembershipStatus`, `JoinRequestStatus`, `WorkspaceSummary`, `ClassPreview`, `ClassJoinRequestView`, `normalizeClassCode`, `hashClassCode`, and `resolveClassCodePepper`.
- Produces Prisma models: `ClassJoinCode`, `ClassJoinRequest`, and `ClassInvite`.

- [ ] **Step 1: Write the failing schema and contract tests**

```ts
import { describe, expect, it } from "vitest";
import { Prisma, hashClassCode, resolveClassCodePepper } from "./index";

describe("class lifecycle schema", () => {
  const models = new Map(Prisma.dmmf.datamodel.models.map((model) => [model.name, model]));

  it("persists lifecycle-aware memberships, join requests, and invitations", () => {
    expect(models.get("Membership")?.fields.map((field) => field.name)).toEqual(
      expect.arrayContaining(["status", "joinedAt", "invitedById"]),
    );
    expect(models.get("ClassGroup")?.fields.map((field) => field.name)).toContain("inviteCodeDeprecated");
    expect(models.get("ClassJoinCode")?.fields.map((field) => field.name)).toEqual(
      expect.arrayContaining(["classGroupId", "codeHash", "codeHint", "expiresAt", "revokedAt", "useCount"]),
    );
    expect(models.get("ClassJoinRequest")?.fields.map((field) => field.name)).toEqual(
      expect.arrayContaining(["classGroupId", "learnerId", "status", "resolvedById", "resolvedAt"]),
    );
    expect(models.get("ClassInvite")?.fields.map((field) => field.name)).toEqual(
      expect.arrayContaining(["tokenHash", "email", "expiresAt", "revokedAt", "acceptedById"]),
    );
  });
});

describe("class code secret", () => {
  it("fails closed without a production pepper", () => {
    expect(() => resolveClassCodePepper({ NODE_ENV: "production" })).toThrow(/CLASS_CODE_PEPPER/);
  });

  it("normalizes display separators before hashing", () => {
    expect(hashClassCode(" morning-24 ", "test-pepper-0123456789-0123456789")).toBe(
      hashClassCode("MORNING24", "test-pepper-0123456789-0123456789"),
    );
  });
});
```

- [ ] **Step 2: Run the schema test and confirm it fails**

Run: `pnpm --filter @lingualoop/db test -- class-lifecycle-schema.test.ts`
Expected: FAIL because lifecycle fields and models do not exist.

- [ ] **Step 3: Add the additive Prisma models and shared contracts**

Within the existing `ClassGroup` model, replace `inviteCode String @unique` with `inviteCodeDeprecated String? @unique @map("inviteCode")` for one additive/backfill release. No application query may use the deprecated field. Then add:

```prisma
model ClassJoinCode {
  id           String   @id @default(cuid())
  classGroupId String
  createdById  String
  codeHash     String   @unique
  codeHint     String
  expiresAt    DateTime?
  maxUses      Int?
  useCount     Int      @default(0)
  revokedAt    DateTime?
  createdAt    DateTime @default(now())

  classGroup ClassGroup @relation(fields: [classGroupId], references: [id], onDelete: Cascade)
  createdBy  User       @relation("ClassJoinCodeCreator", fields: [createdById], references: [id])

  @@index([classGroupId, revokedAt])
}

model ClassJoinRequest {
  id           String   @id @default(cuid())
  classGroupId String
  learnerId    String
  status       String   @default("pending")
  message      String   @default("")
  requestedAt  DateTime @default(now())
  resolvedAt   DateTime?
  resolvedById String?

  classGroup ClassGroup @relation(fields: [classGroupId], references: [id], onDelete: Cascade)
  learner    User       @relation("JoinRequestLearner", fields: [learnerId], references: [id], onDelete: Cascade)
  resolvedBy User?      @relation("JoinRequestResolver", fields: [resolvedById], references: [id])

  @@unique([classGroupId, learnerId])
  @@index([classGroupId, status, requestedAt])
}

model ClassInvite {
  id           String   @id @default(cuid())
  classGroupId String
  createdById  String
  tokenHash    String   @unique
  email        String?
  expiresAt    DateTime
  maxUses      Int      @default(1)
  useCount     Int      @default(0)
  revokedAt    DateTime?
  acceptedById String?
  createdAt    DateTime @default(now())

  classGroup ClassGroup @relation(fields: [classGroupId], references: [id], onDelete: Cascade)
  createdBy  User       @relation("ClassInviteCreator", fields: [createdById], references: [id])
  acceptedBy User?      @relation("ClassInviteAcceptor", fields: [acceptedById], references: [id])

  @@index([classGroupId, expiresAt])
}
```

```ts
export type MembershipStatus = "invited" | "active" | "suspended" | "removed";
export type JoinRequestStatus = "pending" | "approved" | "rejected" | "cancelled";

export interface WorkspaceSummary {
  membershipId: string;
  organizationId: string;
  organizationName: string;
  classGroupId: string;
  className: string;
  role: Role;
  status: MembershipStatus;
}

export interface ClassPreview {
  classGroupId: string;
  organizationName: string;
  className: string;
  termLabel: string | null;
  primaryTeacherName: string;
  requestState: JoinRequestStatus | "none";
}
```

- [ ] **Step 4: Backfill existing memberships as active and seed the primary instructor idempotently**

Implement the class-code helpers in `packages/db/src/class-code.ts`, export them from `packages/db/src/index.ts`, and document `CLASS_CODE_PEPPER` in `.env.example`. Production must fail closed unless it is at least 32 characters; test/development may use an explicit stable development value. Update `seed.ts` so every seeded membership writes `status: "active"` and `joinedAt`, and `Morning Cohort` points to Nancy as its primary instructor. Backfill the current plaintext code into an idempotently seeded `ClassJoinCode` whose `codeHash` is an HMAC of normalized `MORNING24` using the configured class-code pepper; retain only `codeHint: "...G24"`, then clear `inviteCodeDeprecated`. Add inverse Prisma relations required by the three new models. Use `upsert`; do not delete existing rows. A later cleanup migration may drop the mapped legacy column only after production backfill verification.

- [ ] **Step 5: Generate Prisma, push the additive schema, and run tests**

Run: `pnpm --filter @lingualoop/db db:generate`
Run: `pnpm db:push`
Run: `pnpm --filter @lingualoop/db test -- class-lifecycle-schema.test.ts`
Run: `pnpm --filter @lingualoop/db test -- class-code.test.ts`
Expected: all commands pass and existing seeded records remain present.

- [ ] **Step 6: Checkpoint without committing**

Record the passing commands and changed schema/contracts in the execution log. Do not stage or commit without user authorization.

### Task 2: Make active workspace selection explicit

**Files:**
- Modify: `apps/web/src/lib/session-token.ts`
- Modify: `apps/web/src/lib/auth.ts`
- Modify: `apps/web/src/features/auth/actions.ts`
- Create: `apps/web/src/features/workspaces/service.ts`
- Create: `apps/web/src/features/workspaces/actions.ts`
- Create: `apps/web/src/features/workspaces/service.test.ts`
- Create: `apps/web/src/app/workspaces/page.tsx`

**Interfaces:**
- Consumes: `WorkspaceSummary`, lifecycle-aware `Membership`.
- Produces: `SessionClaimsV2`, `listWorkspaces(userId)`, `selectWorkspace(userId, membershipId)`, and `selectWorkspaceAction(formData)`.

- [ ] **Step 1: Write failing workspace policy tests**

```ts
describe("selectWorkspace", () => {
  it("returns only an active membership owned by the signed-in user", async () => {
    const result = await selectWorkspace(db, { userId: "u1", membershipId: "m1" });
    expect(result).toMatchObject({ ok: true, workspace: { membershipId: "m1", classGroupId: "c1" } });
  });

  it.each(["suspended", "removed"])("rejects a %s membership", async (status) => {
    db.membership.findFirst.mockResolvedValue({ id: "m1", userId: "u1", status });
    await expect(selectWorkspace(db, { userId: "u1", membershipId: "m1" })).resolves.toEqual({
      ok: false,
      code: "workspace_unavailable",
    });
  });
});
```

- [ ] **Step 2: Run the focused test and confirm it fails**

Run: `pnpm --filter @lingualoop/web test -- src/features/workspaces/service.test.ts`
Expected: FAIL because the workspace service is missing.

- [ ] **Step 3: Define and sign versioned session claims**

```ts
export interface SessionClaimsV2 {
  version: 2;
  userId: string;
  membershipId: string | null;
  expiresAt: number;
}

export async function createSession(userId: string, membershipId: string | null): Promise<void> {
  const claims: SessionClaimsV2 = {
    version: 2,
    userId,
    membershipId,
    expiresAt: Date.now() + SESSION_TTL_MS,
  };
  await setSignedSessionCookie(claims);
}
```

Keep the V1 parser during migration and upgrade it after the next successful login or workspace choice.

- [ ] **Step 4: Implement workspace listing and selection**

```ts
export async function selectWorkspace(
  db: WorkspaceDb,
  input: { userId: string; membershipId: string },
): Promise<SelectWorkspaceResult> {
  const membership = await db.membership.findFirst({
    where: { id: input.membershipId, userId: input.userId, status: "active" },
    include: { classGroup: { include: { org: true } } },
  });
  if (!membership) return { ok: false, code: "workspace_unavailable" };
  return { ok: true, workspace: toWorkspaceSummary(membership) };
}
```

Login rules: zero active memberships redirects to `/join`; one writes that membership into the session; more than one redirects to `/workspaces` with no active membership claim.

- [ ] **Step 5: Build the chooser and rotate the session in the action**

The chooser renders organization, class, and role for each active membership. `selectWorkspaceAction` validates the membership ID, calls the service, rotates the signed session with the selected membership, and returns the role-aware destination.

- [ ] **Step 6: Run auth, workspace, and membership tests**

Run: `pnpm --filter @lingualoop/web test -- src/features/workspaces src/lib/membership-access.test.ts src/features/auth/actions.test.ts`
Expected: all tests pass, including multi-membership selection and suspended-membership denial.

- [ ] **Step 7: Checkpoint without committing**

Document the session migration behavior and passing focused suites.

### Task 3: Implement privacy-safe class preview and approval-first requests

**Files:**
- Create: `apps/web/src/features/classes/membership-service.ts`
- Create: `apps/web/src/features/classes/membership-service.test.ts`
- Create: `apps/web/src/features/classes/actions.ts`
- Create: `apps/web/src/app/join/page.tsx`
- Create: `apps/web/src/app/join/[code]/page.tsx`
- Create: `apps/web/src/app/app/class/page.tsx`
- Modify: `apps/web/src/app/no-access/page.tsx`

**Interfaces:**
- Consumes: `ClassPreview`, active user identity, normalized code hash.
- Produces: `previewClassByCode`, `requestClassJoin`, `cancelJoinRequest`, `JoinActionResult`.

- [ ] **Step 1: Write failing request-state tests**

```ts
it("creates a pending request without creating a membership", async () => {
  const result = await requestClassJoin(db, {
    learnerId: "u1",
    normalizedCode: "MORNING24",
    message: "I am in the Tuesday group",
    now,
  });
  expect(result).toEqual({ ok: true, requestId: "jr1", status: "pending" });
  expect(db.membership.create).not.toHaveBeenCalled();
});

it("returns the existing pending request on an idempotent retry", async () => {
  db.classJoinRequest.findUnique.mockResolvedValue({ id: "jr1", status: "pending" });
  await expect(requestClassJoin(db, input)).resolves.toEqual({ ok: true, requestId: "jr1", status: "pending" });
});
```

Cover invalid, expired, revoked, exhausted, already-member, rejected-then-requested-again, concurrent-submit, and cross-organization cases.

- [ ] **Step 2: Run tests and confirm policy failures**

Run: `pnpm --filter @lingualoop/web test -- src/features/classes/membership-service.test.ts`
Expected: FAIL because the service is missing.

- [ ] **Step 3: Consume normalized code hashing and implement preview**

```ts
const normalizedCode = normalizeClassCode(input.code);
const codeHash = hashClassCode(normalizedCode, resolveClassCodePepper(process.env));
const joinCode = await db.classJoinCode.findUnique({ where: { codeHash } });
```

The preview returns only organization name, class name, term, primary teacher display name, and current request state. It never returns member emails, internal IDs in HTML, or class counts that reveal private enrollment.

- [ ] **Step 4: Implement transactional request and cancellation**

Use one row per learner/class. A rejected or cancelled request is reset to pending with a new `requestedAt`; an approved request returns `already_member`. Cancellation is allowed only for the requesting learner while pending.

- [ ] **Step 5: Build code entry, preview, confirmation, and class-status pages**

The join page validates a code before navigation. The preview page clearly says “Request to join”; it never says the learner will join immediately. `/app/class` shows active class data or the pending/rejected request with cancel/retry actions.

- [ ] **Step 6: Replace the membershipless dead end**

Update `/no-access` with links to `/join` and `/workspaces` while retaining logout. Do not reveal whether a class or account exists in error copy.

- [ ] **Step 7: Run service and page-level tests**

Run: `pnpm --filter @lingualoop/web test -- src/features/classes`
Expected: all request lifecycle tests pass.

- [ ] **Step 8: Checkpoint without committing**

Record request-state evidence and the privacy-safe preview contract.

### Task 4: Implement teacher class management, approval, add, and invite

**Files:**
- Modify: `apps/web/src/features/classes/membership-service.ts`
- Modify: `apps/web/src/features/classes/membership-service.test.ts`
- Modify: `apps/web/src/features/classes/actions.ts`
- Create: `apps/web/src/app/teach/classes/page.tsx`
- Create: `apps/web/src/app/teach/classes/[id]/page.tsx`
- Create: `apps/web/src/features/classes/class-management.tsx`
- Create: `apps/web/src/features/classes/invite-delivery.ts`
- Create: `apps/web/src/app/invite/[token]/page.tsx`
- Modify: `apps/web/src/features/auth/actions.ts`
- Modify: `apps/web/src/features/auth/forms.tsx`
- Modify: `apps/web/src/app/(auth)/login/page.tsx`
- Modify: `apps/web/src/app/(auth)/register/page.tsx`

**Interfaces:**
- Produces: `createClass`, `resolveJoinRequest`, `addExistingLearner`, `createTargetedInvite`, `previewClassInvite`, `acceptClassInvite`, `revokeInvite`, `rotateClassCode`.
- Emits typed notification commands consumed by Task 5.

- [ ] **Step 1: Add failing authorization and idempotency tests**

```ts
it("approves a request and activates one learner membership atomically", async () => {
  const result = await resolveJoinRequest(db, {
    actor: teacherScope,
    requestId: "jr1",
    decision: "approve",
    now,
  });
  expect(result).toMatchObject({ ok: true, status: "approved", membershipId: "m2" });
});

it("cannot resolve a request from another class", async () => {
  await expect(resolveJoinRequest(db, { actor: teacherScope, requestId: "foreign", decision: "approve", now }))
    .resolves.toEqual({ ok: false, code: "request_not_found" });
});
```

Also cover exact-email add, unknown-email invitation, already-member, suspended membership, invite expiry, revoke, resend, and code rotation.

Invitation acceptance tests must also cover valid preview, invalid/expired/revoked/already-used tokens with indistinguishable public errors, wrong-email denial, idempotent already-member acceptance, and an internal-only post-auth return path that rejects absolute and protocol-relative URLs.

- [ ] **Step 2: Run the focused tests and confirm they fail**

Run: `pnpm --filter @lingualoop/web test -- src/features/classes/membership-service.test.ts`
Expected: new teacher-management cases fail.

- [ ] **Step 3: Implement transactions for approve, reject, and exact-email add**

Approval updates the request and upserts an active learner membership in one transaction. Exact-email add normalizes the email and finds an eligible learner; unauthorized callers receive `forbidden`, while eligible callers receive a generic success result that does not expose whether a new-account invite was needed.

- [ ] **Step 4: Implement targeted invitations and the delivery boundary**

Generate 32 random bytes, store only the SHA-256/HMAC hash, and return the one-time plaintext link to the action. Define `ClassInviteDelivery` in `invite-delivery.ts`; its development implementation persists the invitation and returns a copy-link result without logging the token. The account/admin plan later adapts this boundary to `EmailService`, so this release has no forward dependency.

```ts
export interface ClassInviteDelivery {
  deliver(input: { inviteId: string; email: string | null; acceptUrl: string }): Promise<
    | { kind: "development_copy_link"; acceptUrl: string }
    | { kind: "queued"; outboxId: string }
  >;
}
```

The membership service receives this interface as a dependency; it never imports a concrete email or development adapter.

Store only the invitation-token HMAC. `/invite/[token]` may render only organization, class, term, and primary-teacher display name. Acceptance revalidates token state and the signed-in user's normalized email inside the transaction, activates exactly one learner membership, consumes the invitation once, rotates the session to that membership, and redirects to `/app/class`. Unauthenticated visitors sign in or register with a validated internal return path back to the invitation; external, protocol-relative, and backslash paths are discarded.

- [ ] **Step 5: Build class index and management UI**

The class index lists only classes in the actor’s organization and exposes Create class. The class detail contains Overview, Pending requests, Students, Invitations, and Settings sections. Approval/rejection and add/invite actions preserve input and render inline status.

- [ ] **Step 6: Run service and component tests**

Run: `pnpm --filter @lingualoop/web test -- src/features/classes`
Expected: class authorization, request resolution, and invitation-state tests pass.

- [ ] **Step 7: Checkpoint without committing**

Record tenant-isolation and idempotency evidence.

### Task 5: Add typed notifications and complete the shell

**Files:**
- Create: `apps/web/src/features/notifications/contracts.ts`
- Create: `apps/web/src/features/notifications/service.ts`
- Create: `apps/web/src/features/notifications/service.test.ts`
- Create: `apps/web/src/components/icon.tsx`
- Create: `apps/web/src/components/user-menu.tsx`
- Create: `apps/web/src/components/toast-provider.tsx`
- Create: `apps/web/src/components/toast-provider.test.tsx`
- Create: `apps/web/src/components/confirmation-dialog.tsx`
- Create: `apps/web/src/components/confirmation-dialog.test.tsx`
- Create: `apps/web/src/features/auth/demo-credentials.ts`
- Create: `apps/web/src/features/auth/demo-credentials.test.ts`
- Modify: `apps/web/src/components/shell.tsx`
- Modify: `apps/web/src/app/globals.css`
- Modify: `apps/web/src/app/layout.tsx`
- Modify: `apps/web/src/features/auth/forms.tsx`
- Modify: `apps/web/src/features/teacher/lesson-builder.tsx`
- Modify: `apps/web/src/features/teacher/teacher-settings.tsx`
- Modify: `apps/web/src/features/student/settings.tsx`
- Modify: `apps/web/src/features/student/test-runner.tsx`
- Create: `apps/web/src/components/shell.test.tsx`

**Interfaces:**
- Produces: `NotificationCommand`, `createNotifications`, `getUnreadNotificationCount`, local `Icon`, `ToastProvider`, `useToast`, `ConfirmationDialog`, and `getDevelopmentDemoCredentials`.
- Consumes class lifecycle events from Tasks 3 and 4.

- [ ] **Step 1: Write failing notification contract tests**

```ts
const notificationCommand = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("class_join_requested"), recipientId: id, classId: id, learnerName: z.string() }),
  z.object({ kind: z.literal("class_join_approved"), recipientId: id, classId: id, className: z.string() }),
  z.object({ kind: z.literal("class_invited"), recipientId: id, classId: id, className: z.string() }),
]);

it("maps a join request to teacher copy and a useful destination", () => {
  expect(toNotificationRecord(command)).toMatchObject({
    kind: "class_join_requested",
    href: "/teach/classes/c1?tab=requests",
  });
});
```

- [ ] **Step 2: Run the tests and confirm they fail**

Run: `pnpm --filter @lingualoop/web test -- src/features/notifications/service.test.ts src/components/shell.test.tsx`
Expected: FAIL because typed notification and shell actions are absent.

- [ ] **Step 3: Centralize notification record creation**

Persist title, body, href, entity type/id, actor name, and read state through validated commands. Replace class lifecycle notification JSON construction with this service.

- [ ] **Step 4: Replace icon fonts with local SVGs**

```tsx
export type IconName = "home" | "lessons" | "notifications" | "account" | "logout" | "menu" | "close" | "classes";

export function Icon({ name, className }: { name: IconName; className?: string }) {
  const path = ICON_PATHS[name];
  return <svg aria-hidden="true" viewBox="0 0 24 24" className={className}><path d={path} /></svg>;
}
```

Remove both Google Fonts stylesheet links from `layout.tsx`, including Material Symbols, Inter, and Lexend. Use explicit system/local font stacks in `globals.css`; Release 1 must make no runtime request to `fonts.googleapis.com` or `fonts.gstatic.com`.

- [ ] **Step 5: Add class context, notification button, and user menu**

The header displays class and organization at desktop and class name at mobile. The notification button has an accessible name and unread badge. The user menu contains Account, Workspaces, and Log out and restores focus when closed.

- [ ] **Step 6: Make the mobile drawer an accessible dialog**

Add `role="dialog"`, `aria-modal="true"`, Escape close, initial focus, tab containment, and trigger-focus restoration. Use the existing reduced-motion CSS.

- [ ] **Step 7: Replace native alerts/confirms and gate demo credentials**

Wrap the authenticated tree in `ToastProvider`. Replace every current `window.alert` with inline status or a polite toast, and every `window.confirm` with `ConfirmationDialog` that traps focus, supports Escape/cancel, restores trigger focus, and exposes pending state. `getDevelopmentDemoCredentials` returns fixtures only when `NODE_ENV !== "production"`; the login form renders no fixture email or password in production. Add a repository scan assertion covering `apps/web/src` so new native alert/confirm calls fail tests.

- [ ] **Step 8: Run component, accessibility, and existing E2E tests**

Run: `pnpm --filter @lingualoop/web test -- src/components src/features/notifications src/features/auth/demo-credentials.test.ts src/features/student/test-runner.test.tsx`
Run: `pnpm --filter @lingualoop/web e2e --grep "auth|Student perspective|Teacher perspective"`
Expected: shell interactions pass by keyboard and existing role navigation remains intact.

- [ ] **Step 9: Checkpoint without committing**

Capture desktop/mobile shell screenshots and test evidence.

### Task 6: Prove the complete class lifecycle in the browser

**Files:**
- Create: `apps/web/e2e/class-membership.spec.ts`
- Create: `apps/web/e2e/helpers.ts`
- Create: `docs/reviews/implementation/requirements-matrix.md`

**Interfaces:**
- Consumes every interface from Tasks 1 through 5.
- Produces release-level browser evidence and requirements traceability.

- [ ] **Step 1: Write failing E2E journeys**

```ts
test("learner request is approved by the scoped teacher", async ({ browser }) => {
  const learner = await browser.newPage();
  await login(learner, learnerEmail);
  await learner.goto("/join/MORNING24");
  await learner.getByRole("button", { name: "Request to join" }).click();
  await expect(learner.getByText("Request pending")).toBeVisible();

  const teacher = await browser.newPage();
  await login(teacher, "nancy@lingualoop.dev");
  await teacher.goto(`/teach/classes/${classId}?tab=requests`);
  await teacher.getByRole("button", { name: `Approve ${learnerName}` }).click();

  await learner.reload();
  await expect(learner.getByText("Morning Cohort")).toBeVisible();
});
```

Add teacher exact-email add, unknown-email invite, rejection/retry, invalid/expired/revoked code, multiple workspace choice, suspended membership, header notification, quick logout, and mobile keyboard navigation.

- [ ] **Step 2: Run the E2E file and confirm the new journeys fail before implementation is complete**

Run: `pnpm --filter @lingualoop/web e2e -- e2e/class-membership.spec.ts`
Expected: failures identify missing journey steps.

- [ ] **Step 3: Finish only the UI wiring needed by the failing journeys**

Do not weaken assertions or seed active memberships to bypass requests. Preserve exact fixture cleanup for created users, requests, invitations, and classes.

- [ ] **Step 4: Run the release verification gate**

Run: `pnpm test`
Run: `pnpm lint`
Run: `pnpm build`
Run: `pnpm --filter @lingualoop/web e2e`
Run: `pnpm audit --prod`
Expected: all commands pass and the full E2E suite terminates cleanly.

- [ ] **Step 5: Update the requirements matrix**

Map mockups 29, 30, and 31 plus shell portions of 01 and 03 to their routes, services, models, unit tests, component tests, and E2E evidence.

- [ ] **Step 6: Independent review checkpoint**

Request a read-only review of tenancy, privacy, state transitions, focus behavior, and recovery. Resolve every Critical or Important finding before calling Release 1 complete.

- [ ] **Step 7: Checkpoint without committing**

Report the final verification output and leave the verified changes uncommitted unless the user separately authorizes a commit.
