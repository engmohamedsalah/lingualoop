# Quality and Dependency Gate Remediation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make lint and E2E verification deterministic and remove production dependency advisories without an unverified framework-major upgrade.

**Architecture:** Replace Next's interactive lint wrapper with an explicit ESLint CLI configuration. Verify the already repaired Playwright flow in the complete suite. Resolve advisories by preferring a compatible Next 15 patch, then narrowly tested pnpm overrides only when necessary.

**Tech Stack:** pnpm 10, Turborepo 2, Next.js 15, ESLint, Playwright, npm registry audit metadata.

**Spec:** `docs/superpowers/specs/2026-08-14-security-assessment-remediation-design.md`

**Prerequisites:** Complete both `2026-08-14-auth-tenant-remediation.md` and `2026-08-14-assessment-integrity-remediation.md` first. This plan verifies their final E2E fixtures and visible MCQ interaction.

## Global Constraints

- Do not upgrade across a Next.js major in this remediation.
- Do not suppress audit findings or exclude production dependencies from the audit.
- Every override must pass unit tests, lint, build, and E2E.
- Do not commit, push, or open a pull request unless the user explicitly asks.

---

### Task 1: Replace interactive lint with ESLint CLI

**Files:**
- Create: `apps/web/eslint.config.mjs`
- Modify: `apps/web/package.json`
- Modify: `pnpm-lock.yaml`

**Interfaces:**
- Produces: `pnpm lint` as a non-interactive command

- [ ] **Step 1: Capture the current failing gate**

Run: `pnpm lint`

Expected: FAIL because `next lint` opens the setup prompt.

- [ ] **Step 2: Install matching lint dependencies**

Add `eslint`, `eslint-config-next`, and `@eslint/eslintrc` to `@lingualoop/web` dev dependencies, keeping `eslint-config-next` on the installed Next 15 patch line.

- [ ] **Step 3: Add flat configuration**

Create an ESM config using `FlatCompat`, extending `next/core-web-vitals` and `next/typescript`, with ignores for `.next/**`, `test-results/**`, `playwright-report/**`, and generated `next-env.d.ts`.

Change the web script to `"lint": "eslint ."`.

- [ ] **Step 4: Run lint and fix only actionable violations**

Run: `pnpm lint`

Expected: exit 0. Fix violations without disabling rules globally; use the narrowest inline exception only when framework-generated code requires it.

---

### Task 2: Reconfirm complete E2E determinism

**Files:**
- Modify only if failures require evidence-backed corrections: `apps/web/e2e/*.spec.ts`

**Interfaces:**
- Consumes: assessment plan's visible label interaction and isolated fixtures
- Produces: one clean 16+ test browser run

- [ ] **Step 1: Run the complete suite twice**

Run: `pnpm --filter @lingualoop/web exec playwright test --repeat-each=2`

Expected: every test passes twice. A failure must be debugged through its trace and screenshot before any edit.

- [ ] **Step 2: Confirm test fixtures do not delete unrelated local data**

Replace broad cleanup such as deleting every attempt for a seeded user with fixture-specific IDs or test-created assignments/users. Re-run the affected file after each cleanup change.

---

### Task 3: Resolve production dependency advisories on the current major

**Files:**
- Modify: `package.json` only if pnpm overrides are required
- Modify: `apps/web/package.json` if a compatible Next 15 patch is available
- Modify: `pnpm-lock.yaml`
- Create only if an advisory remains: `docs/reviews/DEPENDENCY-REMEDIATION.md`

**Interfaces:**
- Consumes: registry metadata for Next 15, `sharp`, and `postcss`
- Produces: clean `pnpm audit --prod`, or an evidence record proving a major migration is required

- [ ] **Step 1: Record the current audit and dependency paths**

Run:

```text
pnpm audit --prod
pnpm --filter @lingualoop/web why sharp
pnpm --filter @lingualoop/web why postcss
```

Expected baseline: advisories trace through Next to `sharp@0.34.5` and `postcss@8.4.31`.

- [ ] **Step 2: Query compatible Next 15 releases**

Run registry queries for the latest `next@15` version and its `dependencies.postcss`/`optionalDependencies.sharp`. If a newer Next 15 patch resolves both vulnerable ranges, update Next and matching `eslint-config-next`, install, and skip Step 3.

- [ ] **Step 3: If necessary, test narrow overrides**

When no Next 15 patch resolves the paths, add root pnpm overrides for exactly `sharp >= 0.35.0` and `postcss >= 8.5.23`, regenerate the lockfile, and verify the resolved graph with `pnpm why`. Remove an override immediately if install peer checks, build, or runtime image/CSS behavior fails.

- [ ] **Step 4: Run the complete verification gate**

Run:

```text
pnpm test
pnpm lint
pnpm build
pnpm --filter @lingualoop/web e2e
pnpm audit --prod
git diff --check
```

Expected: all commands exit 0. If the audit alone still fails and the only compatible fix is Next 16+, do not upgrade; write `docs/reviews/DEPENDENCY-REMEDIATION.md` with exact advisories, attempted compatible versions/overrides, failing command evidence, and the required follow-up migration.
