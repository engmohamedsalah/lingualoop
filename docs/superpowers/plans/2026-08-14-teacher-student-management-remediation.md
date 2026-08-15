# Teacher and Student Management Remediation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the dashboard-only roster with searchable, privacy-aware student management, individual learner detail, teacher notes, level overrides, and safe membership controls.

**Architecture:** Build a server-side roster query and student-detail service over the active teaching scope produced by the shell/class plan. Keep privacy projection in pure view-model functions, require class-scoped authorization before every learner read/write, and record teacher notes and membership transitions as auditable domain events.

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript, Prisma/SQLite, Zod, Vitest, React Testing Library, Playwright.

**Spec:** `docs/superpowers/specs/2026-08-14-product-completeness-remediation-design.md`

## Global Constraints

- Consume the active membership and lifecycle contracts from `2026-08-14-shell-class-membership-remediation.md`.
- Search, filter, sort, and pagination execute in Prisma; do not load an organization roster and filter it in React.
- A teacher can read or mutate only learners with an active or suspended membership in the teacher’s active class.
- `teacherVisibility=false` hides progress, attempts, learning items, and level evidence; identity and membership administration remain visible.
- Teacher notes are private to authorized teachers/admins unless an explicit future visibility field says otherwise.
- Removing or suspending membership never deletes learner-owned attempts, content, or progress history.
- Do not commit, push, or open a PR without explicit user authorization.

---

## File map

- `packages/db/prisma/schema.prisma`: teacher notes and membership-event persistence.
- `packages/types/src/index.ts`: roster filters, rows, student detail, notes, and level provenance.
- `apps/web/src/features/teacher/students/service.ts`: scoped roster/detail queries and management commands.
- `apps/web/src/features/teacher/students/view-model.ts`: privacy projection and display mapping.
- `apps/web/src/features/teacher/students/actions.ts`: validated server actions.
- `apps/web/src/features/teacher/students/roster.tsx`: search/filter/pagination and responsive results.
- `apps/web/src/features/teacher/students/student-detail.tsx`: learner summary, evidence, notes, and actions.
- `apps/web/src/app/teach/students/page.tsx`: dedicated roster route.
- `apps/web/src/app/teach/students/[studentId]/page.tsx`: scoped student detail route.
- `apps/web/src/app/teach/students/[studentId]/notes/page.tsx`: focused note history/composer.
- `apps/web/src/app/teach/page.tsx`: dashboard roster becomes a summary linked to Students.

### Task 1: Add notes and membership-event persistence

**Files:**
- Modify: `packages/db/prisma/schema.prisma`
- Modify: `packages/types/src/index.ts`
- Create: `packages/db/src/teacher-student-schema.test.ts`

**Interfaces:**
- Produces Prisma models `TeacherNote` and `MembershipEvent`.
- Produces `RosterQuery`, `RosterRow`, `StudentDetailView`, and `TeacherNoteView`.

- [ ] **Step 1: Write the failing schema test**

```ts
it("stores private teacher notes and membership lifecycle events", () => {
  const models = new Map(Prisma.dmmf.datamodel.models.map((model) => [model.name, model]));
  expect(models.get("TeacherNote")?.fields.map((field) => field.name)).toEqual(
    expect.arrayContaining(["orgId", "classGroupId", "learnerId", "authorId", "body", "createdAt"]),
  );
  expect(models.get("MembershipEvent")?.fields.map((field) => field.name)).toEqual(
    expect.arrayContaining(["membershipId", "actorId", "kind", "reason", "createdAt"]),
  );
});
```

- [ ] **Step 2: Run the test and verify failure**

Run: `pnpm --filter @lingualoop/db test -- teacher-student-schema.test.ts`
Expected: FAIL because the models do not exist.

- [ ] **Step 3: Add additive persistence and indexes**

```prisma
model TeacherNote {
  id           String   @id @default(cuid())
  orgId        String
  classGroupId String
  learnerId    String
  authorId     String
  body         String
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  learner User @relation("TeacherNoteLearner", fields: [learnerId], references: [id], onDelete: Cascade)
  author  User @relation("TeacherNoteAuthor", fields: [authorId], references: [id])

  @@index([classGroupId, learnerId, createdAt])
  @@index([orgId, authorId])
}

model MembershipEvent {
  id           String   @id @default(cuid())
  membershipId String
  actorId      String
  kind         String
  reason       String   @default("")
  createdAt    DateTime @default(now())

  membership Membership @relation(fields: [membershipId], references: [id], onDelete: Cascade)
  actor      User       @relation("MembershipEventActor", fields: [actorId], references: [id])

  @@index([membershipId, createdAt])
}
```

- [ ] **Step 4: Define exact shared view contracts**

```ts
export interface RosterQuery {
  search: string;
  status: "all" | MembershipStatus;
  visibility: "all" | "visible" | "hidden";
  sort: "name" | "recent" | "level";
  cursor: string | null;
  pageSize: number;
}

export interface RosterRow {
  membershipId: string;
  learnerId: string;
  name: string;
  email: string;
  membershipStatus: MembershipStatus;
  progressVisible: boolean;
  summary: { level: string | null; lastActiveAt: string | null } | null;
}
```

- [ ] **Step 5: Generate, push, and test**

Run: `pnpm --filter @lingualoop/db db:generate`
Run: `pnpm db:push`
Run: `pnpm --filter @lingualoop/db test -- teacher-student-schema.test.ts`
Expected: PASS without deleting current learner data.

- [ ] **Step 6: Checkpoint without committing**

Record migration and contract evidence.

### Task 2: Build the scoped roster query and privacy projection

**Files:**
- Create: `apps/web/src/features/teacher/students/service.ts`
- Create: `apps/web/src/features/teacher/students/service.test.ts`
- Create: `apps/web/src/features/teacher/students/view-model.ts`
- Create: `apps/web/src/features/teacher/students/view-model.test.ts`

**Interfaces:**
- Consumes: `ScopedSessionUser`, `RosterQuery`, active membership statuses.
- Produces: `listRoster(db, actor, query)` and `toRosterRow(record)`.

- [ ] **Step 1: Write failing scope, query, and privacy tests**

```ts
it("constrains roster search to the active class before applying the name filter", async () => {
  await listRoster(db, teacherScope, { ...defaultQuery, search: "ahmed" });
  expect(db.membership.findMany).toHaveBeenCalledWith(expect.objectContaining({
    where: expect.objectContaining({
      classGroupId: teacherScope.classGroupId,
      role: "learner",
      user: { OR: [{ name: { contains: "ahmed" } }, { email: { contains: "ahmed" } }] },
    }),
  }));
});

it("returns no progress summary when learner visibility is disabled", () => {
  expect(toRosterRow(hiddenRecord).summary).toBeNull();
});
```

- [ ] **Step 2: Run tests and confirm they fail**

Run: `pnpm --filter @lingualoop/web test -- src/features/teacher/students`
Expected: FAIL because service and view model are missing.

- [ ] **Step 3: Implement validated query normalization**

Clamp page size to 10–50, trim search to 100 characters, map status/visibility/sort through Zod enums, and reject invalid cursors rather than forwarding raw query values to Prisma.

- [ ] **Step 4: Implement server-side pagination and projection**

```ts
const where: Prisma.MembershipWhereInput = {
  classGroupId: actor.classGroupId,
  role: "learner",
  status: query.status === "all" ? { in: ["invited", "active", "suspended"] } : query.status,
  user: query.search
    ? { OR: [{ name: { contains: query.search } }, { email: { contains: query.search } }] }
    : undefined,
};
```

Fetch one extra row to produce `nextCursor`. Include only the latest progress/override/activity fields needed for the table.
`removed` memberships remain available in the explicit membership-event audit history, not the current roster. Pending email-only invitations come from `ClassInvite` and appear in the class Invitations section; invited memberships with an existing user appear in the default roster.

- [ ] **Step 5: Run focused tests**

Run: `pnpm --filter @lingualoop/web test -- src/features/teacher/students`
Expected: scope, pagination, sort, filter, and privacy tests pass.

- [ ] **Step 6: Checkpoint without committing**

Record query-shape and privacy evidence.

### Task 3: Build the responsive Students route

**Files:**
- Create: `apps/web/src/app/teach/students/page.tsx`
- Create: `apps/web/src/features/teacher/students/roster.tsx`
- Create: `apps/web/src/features/teacher/students/roster.test.tsx`
- Modify: `apps/web/src/components/shell.tsx`
- Modify: `apps/web/src/app/teach/page.tsx`

**Interfaces:**
- Consumes: `listRoster`, URL-encoded `RosterQuery`.
- Produces: accessible roster search/filter UI and student-detail links.

- [ ] **Step 1: Write failing component tests**

```tsx
it("explains the roster and preserves filters in the URL", async () => {
  render(<Roster initial={rows} query={defaultQuery} />);
  expect(screen.getByText(/learners who currently belong to/i)).toBeVisible();
  await user.type(screen.getByRole("searchbox", { name: /search students/i }), "Ahmed");
  await user.click(screen.getByRole("button", { name: /apply filters/i }));
  expect(mockReplace).toHaveBeenCalledWith(expect.stringContaining("search=Ahmed"));
});
```

- [ ] **Step 2: Run the component test and verify failure**

Run: `pnpm --filter @lingualoop/web test -- src/features/teacher/students/roster.test.tsx`
Expected: FAIL because the component is missing.

- [ ] **Step 3: Build the server route and client controls**

Render title, active class, explanation, total, Add student, pending-request link, labeled search, status/visibility filters, sort, and paginated results. Desktop uses a semantic table; narrow screens use student cards with the same actions and data.

- [ ] **Step 4: Link every row and simplify the dashboard roster**

Rows link to `/teach/students/[learnerId]`. The dashboard keeps only five recent/attention learners and a “View all students” link. Add Students to teacher navigation.

- [ ] **Step 5: Run component and route tests**

Run: `pnpm --filter @lingualoop/web test -- src/features/teacher/students/roster.test.tsx`
Expected: keyboard, URL state, empty, and responsive rendering tests pass.

- [ ] **Step 6: Checkpoint without committing**

Capture desktop and 375px screenshots.

### Task 4: Add privacy-aware student detail and evidence history

**Files:**
- Modify: `apps/web/src/features/teacher/students/service.ts`
- Modify: `apps/web/src/features/teacher/students/service.test.ts`
- Create: `apps/web/src/app/teach/students/[studentId]/page.tsx`
- Create: `apps/web/src/features/teacher/students/student-detail.tsx`
- Create: `apps/web/src/features/teacher/students/student-detail.test.tsx`

**Interfaces:**
- Produces: `getStudentDetail(db, actor, learnerId): Promise<StudentDetailResult>`.
- Consumes: completed attempts, assignments, progress snapshots, overrides, learning items, membership events, and notes.

- [ ] **Step 1: Write failing detail-scope and privacy tests**

```ts
it("returns not_found for a learner outside the active class", async () => {
  await expect(getStudentDetail(db, teacherScope, "foreign-user")).resolves.toEqual({
    ok: false,
    code: "student_not_found",
  });
});

it("omits educational evidence when visibility is disabled", async () => {
  const result = await getStudentDetail(db, teacherScope, "hidden-user");
  expect(result).toMatchObject({ ok: true, student: { progressVisible: false, evidence: null } });
});
```

- [ ] **Step 2: Run tests and verify failure**

Run: `pnpm --filter @lingualoop/web test -- src/features/teacher/students/service.test.ts`
Expected: new detail cases fail.

- [ ] **Step 3: Implement one scoped detail read model**

First resolve the learner membership by `learnerId`, `classGroupId`, and role. Only then query evidence. Return ISO strings and parsed/validated JSON through explicit decoders; do not pass Prisma records to the client component.

- [ ] **Step 4: Build detail sections and privacy state**

Render identity/membership, level evidence, recent assignments, attempts, learning activity, notes, and membership history. When hidden, replace educational sections with one clear privacy card and omit the data server-side.

- [ ] **Step 5: Run service and component tests**

Run: `pnpm --filter @lingualoop/web test -- src/features/teacher/students`
Expected: tenant, class, privacy, empty, and detail rendering cases pass.

- [ ] **Step 6: Checkpoint without committing**

Record another-organization denial evidence.

### Task 5: Implement notes, level overrides, suspension, and removal

**Files:**
- Modify: `apps/web/src/features/teacher/students/service.ts`
- Modify: `apps/web/src/features/teacher/students/service.test.ts`
- Create: `apps/web/src/features/teacher/students/actions.ts`
- Modify: `apps/web/src/features/teacher/students/student-detail.tsx`
- Create: `apps/web/src/app/teach/students/[studentId]/notes/page.tsx`

**Interfaces:**
- Produces: `addTeacherNote`, `setLearnerLevel`, `resetLearnerLevel`, `changeMembershipStatus`.
- Emits notification commands only for learner-visible level/membership changes.

- [ ] **Step 1: Write failing mutation tests**

```ts
it("sets one scoped CEFR override with actor provenance", async () => {
  const result = await setLearnerLevel(db, {
    actor: teacherScope,
    learnerId: "u2",
    skill: "Reading",
    level: "B2",
  });
  expect(result).toEqual({ ok: true });
  expect(db.cefrOverride.upsert).toHaveBeenCalledWith(expect.objectContaining({
    create: expect.objectContaining({ userId: "u2", skill: "Reading", level: "B2", setById: teacherScope.id }),
  }));
});
```

Cover empty/oversized note, invalid level, hidden-progress mutation denial, foreign learner, suspend, reactivate, remove, repeated removal, and last-teacher protection.

- [ ] **Step 2: Run tests and confirm failure**

Run: `pnpm --filter @lingualoop/web test -- src/features/teacher/students/service.test.ts`
Expected: mutation cases fail.

- [ ] **Step 3: Implement scoped transactional mutations**

`addTeacherNote` limits trimmed body to 2,000 characters. Level mutations require `teacherVisibility=true`. Membership transitions use an explicit transition table and create `MembershipEvent` in the same transaction.

```ts
const allowedTransitions: Record<MembershipStatus, readonly MembershipStatus[]> = {
  invited: ["active", "removed"],
  active: ["suspended", "removed"],
  suspended: ["active", "removed"],
  removed: [],
};
```

- [ ] **Step 4: Add accessible forms and confirmation dialogs**

Notes preserve input on errors. Level controls explain teacher override provenance. Suspension/removal use a semantic dialog, require a reason for removal, and return focus to the triggering control.

- [ ] **Step 5: Run focused suites**

Run: `pnpm --filter @lingualoop/web test -- src/features/teacher/students`
Expected: all mutation and interaction cases pass.

- [ ] **Step 6: Checkpoint without committing**

Record membership-transition and notification evidence.

### Task 6: Prove roster-to-student-management journeys

**Files:**
- Create: `apps/web/e2e/teacher-students.spec.ts`
- Modify: `docs/reviews/implementation/requirements-matrix.md`

**Interfaces:**
- Consumes Tasks 1–5.
- Produces release browser evidence.

- [ ] **Step 1: Write failing E2E coverage**

Cover search by partial name, status filtering, URL persistence, mobile card layout, row drill-in, hidden-progress state, note creation, level override/reset, suspension/reactivation, removal confirmation, foreign-class denial, and dashboard-to-roster navigation.

```ts
test("teacher searches and opens a scoped learner", async ({ page }) => {
  await login(page, teacherEmail);
  await page.goto("/teach/students");
  await page.getByRole("searchbox", { name: "Search students" }).fill("Ahmed");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await page.getByRole("link", { name: /Ahmed K/i }).click();
  await expect(page).toHaveURL(/\/teach\/students\//);
  await expect(page.getByRole("heading", { name: "Ahmed K." })).toBeVisible();
});
```

- [ ] **Step 2: Run the E2E file until all journeys pass without weakening scope assertions**

Run: `pnpm --filter @lingualoop/web e2e -- e2e/teacher-students.spec.ts`
Expected: all cases pass with fixture-specific cleanup.

- [ ] **Step 3: Run the release gate**

Run: `pnpm test`
Run: `pnpm lint`
Run: `pnpm build`
Run: `pnpm --filter @lingualoop/web e2e`
Run: `pnpm audit --prod`
Expected: all commands pass.

- [ ] **Step 4: Update requirements traceability**

Map mockups 01, 02, 12, and 14 to exact routes, services, persistence, and tests.

- [ ] **Step 5: Independent review checkpoint**

Request review of tenant scope, privacy projection, destructive membership transitions, pagination, accessibility, and test cleanup. Resolve all Critical and Important findings.

- [ ] **Step 6: Checkpoint without committing**

Leave verified changes uncommitted until explicit authorization.
