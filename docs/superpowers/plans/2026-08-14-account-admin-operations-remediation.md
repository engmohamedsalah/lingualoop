# Account and Administrator Operations Remediation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver verified/recoverable accounts, revocable device sessions, complete account/data controls, and real organization/class/user administration with audit evidence and local operational adapters.

**Architecture:** Replace identity-only signed sessions with opaque database-backed sessions while keeping cookie verification and rotation explicit. Model one-use account tokens, deletion requests, rate-limit buckets, email outbox entries, and append-only audit events. Admin services apply organization scope before queries and expose narrowly defined commands rather than direct table editors.

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript, Prisma/SQLite, Zod, bcryptjs, Node crypto, Vitest, React Testing Library, Playwright.

**Spec:** `docs/superpowers/specs/2026-08-14-product-completeness-remediation-design.md`

## Global Constraints

- Consume active-membership/workspace, class lifecycle, notification, and preference contracts from earlier plans.
- Store only hashes of session IDs and account tokens; plaintext appears only in the HttpOnly cookie or one-time link.
- Verification/recovery responses do not reveal whether an account exists.
- Password reset revokes all existing sessions for the account in the same transaction.
- Data export includes only the signed-in user’s authorized data and excludes answer keys, other users’ notes, tokens, and secrets.
- Account deletion is a reviewable request, not an immediate cascading delete.
- Organization admins cannot administer another organization; platform-wide operations require an explicit system-admin scope.
- Audit events are append-only and contain IDs/metadata, not passwords, tokens, recordings, or unnecessary learner text.
- Do not commit, push, or open a PR without explicit user authorization.

---

## File map

- `packages/db/prisma/schema.prisma`: sessions, tokens, deletion requests, audit events, rate limits, and email outbox.
- `packages/types/src/index.ts`: account/security/admin/audit contracts.
- `apps/web/src/lib/auth/session-service.ts`: opaque session create/resolve/rotate/revoke.
- `apps/web/src/features/auth/account-token-service.ts`: verification and reset token policies.
- `apps/web/src/features/account`: profile, security, sessions, export, and deletion services/UI.
- `apps/web/src/features/admin`: scoped organization, class, user, membership, invitation, audit, and AI usage services/UI.
- `apps/web/src/lib/email`: provider interface and development outbox adapter.
- `apps/web/src/lib/rate-limit`: persistent limiter interface and database adapter.
- Auth/account/admin routes under `apps/web/src/app`.

### Task 1: Add operational persistence and contracts

**Files:**
- Modify: `packages/db/prisma/schema.prisma`
- Modify: `packages/types/src/index.ts`
- Create: `packages/db/src/account-operations-schema.test.ts`

**Interfaces:**
- Produces models `AuthSession`, `AccountToken`, `AccountDeletionRequest`, `AuditEvent`, `RateLimitBucket`, and `EmailOutbox`.
- Produces `SessionView`, `AccountTokenPurpose`, `DeletionRequestStatus`, and `AuditCommand`.

- [ ] **Step 1: Write failing schema tests**

```ts
it("stores revocable sessions and one-use account operations", () => {
  expect(fieldNames(model("AuthSession"))).toEqual(
    expect.arrayContaining(["tokenHash", "userId", "activeMembershipId", "expiresAt", "revokedAt", "lastSeenAt"]),
  );
  expect(fieldNames(model("AccountToken"))).toEqual(
    expect.arrayContaining(["tokenHash", "userId", "purpose", "expiresAt", "usedAt"]),
  );
  expect(model("AccountDeletionRequest")).toBeDefined();
  expect(model("AuditEvent")).toBeDefined();
});
```

- [ ] **Step 2: Run and confirm failure**

Run: `pnpm --filter @lingualoop/db test -- account-operations-schema.test.ts`
Expected: FAIL because the models are absent.

- [ ] **Step 3: Add additive models and indexes**

```prisma
model AuthSession {
  id                 String   @id @default(cuid())
  tokenHash          String   @unique
  userId             String
  activeMembershipId String?
  expiresAt          DateTime
  revokedAt          DateTime?
  lastSeenAt         DateTime @default(now())
  userAgent          String   @default("")
  ipHash             String   @default("")
  createdAt          DateTime @default(now())

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)
  @@index([userId, revokedAt, expiresAt])
}

model AccountToken {
  id        String   @id @default(cuid())
  tokenHash String   @unique
  userId    String
  purpose   String
  expiresAt DateTime
  usedAt    DateTime?
  createdAt DateTime @default(now())

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)
  @@index([userId, purpose, expiresAt])
}
```

Add deletion request, audit, limiter, and outbox models with organization/user indexes.

- [ ] **Step 4: Define exact contracts**

```ts
export type AccountTokenPurpose = "verify_email" | "reset_password";
export type DeletionRequestStatus = "requested" | "approved" | "cancelled" | "completed";

export interface SessionView {
  id: string;
  current: boolean;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  deviceLabel: string;
}
```

- [ ] **Step 5: Generate, push, and test**

Run: `pnpm --filter @lingualoop/db db:generate`
Run: `pnpm db:push`
Run: `pnpm --filter @lingualoop/db test -- account-operations-schema.test.ts`
Expected: PASS.

- [ ] **Step 6: Checkpoint without committing**

Record additive migration evidence.

### Task 2: Migrate to opaque revocable sessions

**Files:**
- Create: `apps/web/src/lib/auth/session-service.ts`
- Create: `apps/web/src/lib/auth/session-service.test.ts`
- Modify: `apps/web/src/lib/session-token.ts`
- Modify: `apps/web/src/lib/auth.ts`
- Modify: `apps/web/src/features/auth/actions.ts`
- Modify: `apps/web/src/features/workspaces/actions.ts`

**Interfaces:**
- Produces `createAuthSession`, `resolveAuthSession`, `rotateSessionWorkspace`, `revokeSession`, `revokeAllUserSessions`.

- [ ] **Step 1: Write failing session security tests**

Cover hashed storage, invalid/expired/revoked token, rotation, active-membership ownership, last-seen throttling, current-session logout, revoke one device, revoke all other devices, password-reset revocation, and legacy-cookie migration.

```ts
it("stores only the hash of the opaque cookie token", async () => {
  const result = await createAuthSession(db, input);
  expect(result.cookieToken).toHaveLength(64);
  expect(db.authSession.create).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({ tokenHash: hashOpaqueToken(result.cookieToken) }),
  }));
  expect(db.authSession.create).not.toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({ tokenHash: result.cookieToken }),
  }));
});
```

- [ ] **Step 2: Run focused tests and confirm failure**

Run: `pnpm --filter @lingualoop/web test -- src/lib/auth/session-service.test.ts`
Expected: FAIL because the service is absent.

- [ ] **Step 3: Implement token generation, hashing, lookup, and rotation**

Use `randomBytes(32).toString("hex")`. Store SHA-256/HMAC hash and return the plaintext only to the cookie setter. Resolve by hash with `revokedAt: null` and `expiresAt > now`; then validate the active membership is still active and owned by the user.

- [ ] **Step 4: Migrate auth helpers and actions**

Login creates a DB session. Workspace selection updates `activeMembershipId` on the current session and rotates the opaque token. Logout revokes the current row before clearing the cookie. Read legacy signed claims only to create one replacement session, then expire the legacy cookie.

- [ ] **Step 5: Run auth/workspace/session suites**

Run: `pnpm --filter @lingualoop/web test -- src/lib/auth src/features/auth src/features/workspaces`
Expected: all existing role/tenant tests and new revocation cases pass.

- [ ] **Step 6: Checkpoint without committing**

Record cookie migration and revocation evidence.

### Task 3: Implement email verification, recovery, and persistent rate limits

**Files:**
- Create: `apps/web/src/features/auth/account-token-service.ts`
- Create: `apps/web/src/features/auth/account-token-service.test.ts`
- Create: `apps/web/src/lib/email/email-service.ts`
- Create: `apps/web/src/lib/email/development-outbox.ts`
- Create: `apps/web/src/lib/email/class-invite-delivery.ts`
- Modify: `apps/web/src/features/classes/actions.ts`
- Create: `apps/web/src/lib/rate-limit/rate-limiter.ts`
- Create: `apps/web/src/lib/rate-limit/database-rate-limiter.ts`
- Create: `apps/web/src/app/verify-email/page.tsx`
- Create: `apps/web/src/app/forgot-password/page.tsx`
- Create: `apps/web/src/app/reset-password/[token]/page.tsx`
- Modify: `apps/web/src/features/auth/forms.tsx`
- Modify: `apps/web/src/features/auth/actions.ts`

**Interfaces:**
- Produces `EmailService`, `RateLimiter`, `issueAccountToken`, `consumeVerificationToken`, `consumeResetToken`, `requestPasswordReset`.

- [ ] **Step 1: Write token/rate-limit/email tests**

Cover one-use hash, expiry, wrong purpose, already used, concurrent consume, generic reset response, per-IP/email limit, window reset, outbox content with no plaintext password, and resend invalidation.

- [ ] **Step 2: Run tests and confirm failure**

Run: `pnpm --filter @lingualoop/web test -- src/features/auth/account-token-service.test.ts src/lib/email src/lib/rate-limit`
Expected: FAIL because services are missing.

- [ ] **Step 3: Implement adapters and account-token transactions**

```ts
export interface EmailService {
  send(input: { to: string; template: "verify_email" | "reset_password" | "class_invite"; variables: Record<string, string> }): Promise<void>;
}

export interface RateLimiter {
  consume(input: { key: string; limit: number; windowMs: number; now: Date }): Promise<{ allowed: boolean; retryAfterMs: number }>;
}
```

The development adapter writes a safe outbox row and logs only its ID. Implement an email-backed Release 1 `ClassInviteDelivery` adapter in `class-invite-delivery.ts` and switch only the server-action composition root from the development adapter to the email-backed adapter; do not change the interface or membership service. Token consumption uses compare-and-set on `usedAt: null`.

- [ ] **Step 4: Build verification and recovery routes**

All request forms preserve safe fields, use generic responses, and expose expired/used-token recovery. Password reset validates strength, updates the hash, consumes the token, revokes sessions, and records an audit event atomically.

- [ ] **Step 5: Gate production access on verified email according to policy**

Existing seeded accounts are backfilled verified. New learners may complete class request/onboarding but cannot submit graded work until verified; copy explains the restriction and provides resend.

- [ ] **Step 6: Run focused suites**

Run: `pnpm --filter @lingualoop/web test -- src/features/auth src/lib/email src/lib/rate-limit`
Expected: generic-copy, token, rate-limit, and revocation cases pass.

- [ ] **Step 7: Checkpoint without committing**

Record one-use and enumeration-resistance evidence.

### Task 4: Complete account, security, sessions, export, and deletion flows

**Files:**
- Create: `apps/web/src/features/account/service.ts`
- Create: `apps/web/src/features/account/service.test.ts`
- Create: `apps/web/src/features/account/actions.ts`
- Create: `apps/web/src/features/account/profile-form.tsx`
- Create: `apps/web/src/features/account/profile-form.test.tsx`
- Create: `apps/web/src/features/account/security-panel.tsx`
- Create: `apps/web/src/features/account/security-panel.test.tsx`
- Create: `apps/web/src/features/account/data-controls.tsx`
- Create: `apps/web/src/features/account/data-controls.test.tsx`
- Create: `apps/web/src/app/account/page.tsx`
- Create: `apps/web/src/app/account/security/page.tsx`
- Create: `apps/web/src/app/account/data/page.tsx`
- Modify: `apps/web/src/app/app/settings/page.tsx`
- Modify: `apps/web/src/app/teach/settings/page.tsx`
- Modify: `apps/web/src/features/student/settings.tsx`
- Modify: `apps/web/src/features/teacher/teacher-settings.tsx`

**Interfaces:**
- Produces `updateProfile`, `changePassword`, `listSessions`, `revokeOwnSession`, `exportOwnData`, `requestAccountDeletion`, `cancelAccountDeletion`.

- [ ] **Step 1: Write failing account service tests**

Cover safe profile fields, current-password requirement, session rotation, another user’s session denial, deterministic export ownership, exclusion of secrets/teacher-private notes, duplicate deletion request, cancel window, and class/workspace presentation.

- [ ] **Step 2: Run tests and confirm failure**

Run: `pnpm --filter @lingualoop/web test -- src/features/account`
Expected: FAIL because shared account service is absent.

- [ ] **Step 3: Implement scoped account service**

Export uses an explicit allowlist per entity and returns a versioned JSON document. Deletion creates one pending request and audit event. Password change revokes other sessions and rotates the current one.

- [ ] **Step 4: Build unified Account routes**

Profile shows active class/workspace and preferences. Security shows password and device sessions. Data shows export and deletion request status. Learner/teacher navigation points to shared `/account`; role-only settings remain within their workspaces.

- [ ] **Step 5: Add accessible destructive confirmation**

Deletion requires typing the account email and explains the review/cancellation policy. Session revoke announces success and prevents revoking the current session without a logout transition.

- [ ] **Step 6: Run service/component tests**

Run: `pnpm --filter @lingualoop/web test -- src/features/account`
Expected: ownership, secret exclusion, sessions, and accessibility cases pass.

- [ ] **Step 7: Checkpoint without committing**

Record export sample schema and deletion-state evidence without exposing real user data.

### Task 5: Build scoped organization, class, user, and membership administration

**Files:**
- Create: `apps/web/src/features/admin/service.ts`
- Create: `apps/web/src/features/admin/service.test.ts`
- Create: `apps/web/src/features/admin/actions.ts`
- Create: `apps/web/src/features/admin/resource-table.tsx`
- Create: `apps/web/src/features/admin/resource-table.test.tsx`
- Create: `apps/web/src/features/admin/membership-editor.tsx`
- Create: `apps/web/src/features/admin/membership-editor.test.tsx`
- Create: `apps/web/src/app/admin/organizations/page.tsx`
- Create: `apps/web/src/app/admin/classes/page.tsx`
- Create: `apps/web/src/app/admin/users/page.tsx`
- Create: `apps/web/src/app/admin/invitations/page.tsx`
- Modify: `apps/web/src/app/admin/page.tsx`

**Interfaces:**
- Produces scoped list/detail services and commands `createOrganization`, `createAdminClass`, `changeUserMembership`, `suspendUserInOrganization`, `resendInvite`, `revokeInvite`.

- [ ] **Step 1: Write an organization-isolation matrix**

For every list/read/write command, test same-organization success, foreign-organization not-found, system-admin permitted case where defined, malformed input, duplicate retry, and audit creation.

- [ ] **Step 2: Run tests and confirm failure**

Run: `pnpm --filter @lingualoop/web test -- src/features/admin`
Expected: FAIL because services are missing.

- [ ] **Step 3: Implement scoped query/command services**

Services accept `AdminScope` containing actor ID, organization ID, and system-admin boolean. Query `where` clauses include organization before search filters. Commands call class/membership domain services rather than updating rows directly.

- [ ] **Step 4: Replace placeholder admin cards with actionable indexes**

Dashboard links to Organizations, Classes, Users, Invitations, Account requests, Audit, and AI usage. Lists use server pagination, URL filters, honest empty states, and detail/action drawers with accessible confirmation.

- [ ] **Step 5: Run admin service/component tests**

Run: `pnpm --filter @lingualoop/web test -- src/features/admin`
Expected: tenant matrix, pagination, action, and audit cases pass.

- [ ] **Step 6: Checkpoint without committing**

Record cross-organization denial evidence.

### Task 6: Deliver deletion operations, audit viewer, AI usage, and outbox tools

**Files:**
- Extend: `apps/web/src/features/admin/service.ts`
- Extend: `apps/web/src/features/admin/service.test.ts`
- Create: `apps/web/src/app/admin/account-requests/page.tsx`
- Create: `apps/web/src/app/admin/audit/page.tsx`
- Create: `apps/web/src/app/admin/ai-usage/page.tsx`
- Create: `apps/web/src/app/admin/development-outbox/page.tsx`

**Interfaces:**
- Produces `listDeletionRequests`, `approveDeletionRequest`, `completeDeletionRequest`, `listAuditEvents`, `getAiUsageSummary`, `listDevelopmentOutbox`.

- [ ] **Step 1: Write failing operational tests**

Cover deletion transition ordering, retention/anonymization policy, foreign request denial, append-only audit, audit filters, AI aggregation by org/feature/status, cost bounds, production outbox denial, and secret redaction.

- [ ] **Step 2: Run tests and confirm failure**

Run: `pnpm --filter @lingualoop/web test -- src/features/admin`
Expected: new operational cases fail.

- [ ] **Step 3: Implement deletion transition policy**

Approval records reviewer/time. Completion anonymizes identity fields and revokes sessions/tokens while preserving legally/educationally necessary aggregate history according to the documented local policy. Every transition creates an audit event.

- [ ] **Step 4: Implement audit/AI/outbox read models**

Audit rows expose actor, action, entity, time, and safe metadata. AI usage aggregates tokens/cost/latency/status without prompt or learner text. Outbox is available only when `NODE_ENV !== "production"` and masks token links after use.

- [ ] **Step 5: Build operational pages and run tests**

Run: `pnpm --filter @lingualoop/web test -- src/features/admin`
Expected: transition, aggregation, redaction, and environment-guard cases pass.

- [ ] **Step 6: Checkpoint without committing**

Record redaction and environment guard evidence.

### Task 7: Prove account recovery and administrator operations

**Files:**
- Create: `apps/web/e2e/account-security.spec.ts`
- Create: `apps/web/e2e/admin-operations.spec.ts`
- Modify: `docs/reviews/implementation/requirements-matrix.md`

**Interfaces:**
- Consumes Tasks 1–6.
- Produces release evidence.

- [ ] **Step 1: Write E2E journeys**

Cover register/verify, generic forgot password, expired token, reset/session revocation, password change, device revoke, workspace/account context, export ownership, deletion request/cancel, admin user/class/invite actions, foreign-org denial, audit event, AI summary, outbox production denial, and mobile keyboard operation.

- [ ] **Step 2: Run new browser suites**

Run: `pnpm --filter @lingualoop/web e2e -- e2e/account-security.spec.ts e2e/admin-operations.spec.ts`
Expected: all journeys pass with token/session/request fixture cleanup.

- [ ] **Step 3: Run security-focused suites**

Run tampered cookie, expired/revoked session, enumeration copy, token replay, rate-limit, cross-org, export secret scan, and audit redaction tests.

- [ ] **Step 4: Run the full release gate**

Run: `pnpm test`
Run: `pnpm lint`
Run: `pnpm build`
Run: `pnpm --filter @lingualoop/web e2e`
Run: `pnpm audit --prod`
Expected: all commands pass.

- [ ] **Step 5: Update requirements traceability**

Map mockups 29, 30, and 31 plus admin shell requirements 32–40 to routes, services, models, and tests.

- [ ] **Step 6: Independent security and privacy review checkpoint**

Review token/session cryptography, recovery enumeration, rate limits, export/deletion, audit redaction, tenant boundaries, outbox guard, and accessibility. Resolve every Critical and Important finding.

- [ ] **Step 7: Checkpoint without committing**

Leave verified changes uncommitted unless explicitly authorized.
