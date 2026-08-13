# LinguaLoop — Product Shell Gap Audit (Auth, Roles, Tenancy, Admin)

**Date:** 2026-08-07
**Method:** Superpowers brainstorming (codex CLI) over the 28-screen mockup set + build plan, plus independent review.
**Verdict:** The mockups cover the learner and teacher happy paths well. The major gap is the **product shell around them**: identity, tenancy, account management, onboarding, administration, billing, and failure states. The repo's existing "0 issues" audit is accurate for links inside the static demo, but not for a deployable multi-user product.

---

## 1. Recommended identity model (foundation for everything)

One identity, multiple organization memberships, scoped roles — **not** separate student/teacher accounts.

- A user with one role enters that workspace directly after login.
- A dual-role user switches between **authorized** workspaces.
- The current "Switch to Learner/Teacher view" sidebar links must NOT grant a role — in production they become a server-authorized workspace switcher (new screen 30) with a forbidden-access state.
- Teacher activity and learner progress remain separate profiles under the same identity.
- **School admins are tenant-scoped**; **LinguaLoop system admins are internal and cross-tenant**. Never conflate the two.

## 2. The three perspectives

| Perspective | Exists in mockups | Missing | What breaks without it |
|---|---|---|---|
| **Student** | 03–09, 11, 13, 20–23, 27 | Auth, invites/class join, account/security, editable exam target, privacy/data rights, subscription, class membership | Progress has no durable owner; can't join a teacher; assignments/notes have no reliable recipient; access can't be recovered or paid for |
| **Teacher** | 01–02, 12, 14–19, 24–26, 28 | Account acquisition, org/class creation, working invite flow, roster import, class CRUD, profile/security, workspace authz, Teams setup | Sample cohort can't be created; 14's Invite button goes nowhere; lesson/test recipients are assumed to exist; cross-class access undefined |
| **School/System Admin** | Nothing (19 only references "share with school admin") | Dashboard, orgs, users/roles, classes, seats/billing, AI usage, moderation, GDPR, audit logs, feature controls | Multi-tenancy can't be operated safely; seats/permissions uncontrolled; schools can't onboard themselves; compliance and AI costs unmanaged |

## 3. Proposed screen anchors (29–40)

- **29** — Authentication & recovery (login, register, email verify, password reset, SSO matrix, session/logout)
- **30** — Invite acceptance, class join, role/workspace selection (replaces unsafe view toggles)
- **31** — Account & settings (profile, security, target exam, privacy/consent, data export/delete, subscription)
- **32** — Teacher/admin first-run setup (create/join org, first class)
- **33** — Class & invite management (CRUD, codes, capacity, teacher assignment)
- **34** — School-admin dashboard
- **35** — Organization management (domains, branding, policies, SSO config, retention)
- **36** — Users & roles (invite teacher/admin, suspension, role changes, ownership transfer)
- **37** — Billing & seats + AI usage/cost controls
- **38** — Audit logs, content moderation, data requests
- **39** — Teams integration
- **40** — Internal platform administration (feature flags, impersonation, system stats)

## 4. Must-have MVP gaps (priority order)

| Gap | Host | Fix |
|---|---|---|
| Login + registration | 29 | Email auth with learner/teacher/invited entry paths |
| Email verification | 29 | Pending/resend/expired/changed states |
| Password recovery | 29 | Forgot/reset/success; defer to IdP when SSO-only |
| SSO matrix | 29 | Google + Microsoft consumer; Entra tenant SSO for schools/Teams |
| Session lifecycle + logout | 01/03/31/34 | Expiry, reauth, revoked sessions, preserve unsaved work |
| Role-based landing | 30 | Route to 03/01/34 by membership; chooser only for multiple contexts |
| Authorized role switching | 30 | Replace sidebar toggles with authorized switcher + denied state |
| Teacher invites student | 14 → 30/33 | Expiring links + class codes; resend/revoke/seat-limit/wrong-account/already-used states |
| Admin invites teacher | 36 → 30 | Role-scoped invites, least privilege |
| Student joins class | 30 | Code/link → preview school/class/teacher → confirm → invalid/expired handling |
| Teacher first login | 32 → 01 | Profile → create/join org → first class → invite |
| Student first login | 10 → 13 → 03 | Native language, target exam/score/date, consent before placement |
| Admin first login | 32 → 34 | Create org, primary admin, billing owner, policies, first class/import |
| Class management | 01/14 → 33/35 | Create/edit/archive, teacher assignment, terms, capacity, codes, switching |
| Account settings | 31 | Profile, email, avatar, timezone, UI language, security, connected identities, logout |
| Editable target exam | 10/13/09 → 31 | Replace hard-coded IELTS 6.5 with exam/score/date/per-skill goals |
| Privacy & recording consent | 31, before 08 | AI/STT + teacher visibility explained; retention + leaderboard privacy |
| Data export & deletion | 31 → 38 | User requests + tracked admin approval/retention workflow |
| School-admin dashboard | 34 | Classes, active learners, teacher activity, seats, renewals, risks, AI-budget alerts |
| Organization management | 35 | Details, domains, branding, policies, SSO, retention, lifecycle |
| Users & roles | 36 | Search, invites, suspension, role changes, memberships, ownership transfer |
| Billing & seats | 37 | Plan, seats, invoices, payment, renewal, overage, Stripe portal |
| AI usage & cost | 37/40 | Tokens/cost by org/class/feature/model; quotas, alerts, kill switch |
| Audit logs | 38/40 | Auth, role, class, level, content, billing, export, deletion, moderation |
| Loading/job states | 04/07/08/25–27 | Queued/processing/slow/cancelled/completed for ingest, grading, uploads, publishing |
| Error & recovery states | All action screens | Inline validation, permission errors, retries, partial-success, support refs |
| Cold-start/empty states | 01/03/05/14–20/23 | Role-specific first actions instead of demo data |
| Functional mobile nav | All shells | Drawer/bottom-nav with all role-critical destinations |
| Accessibility baseline | All | WCAG AA: keyboard, focus, labels, contrast, captions, zoom, reduced motion, SR |

## 5. Should-have

Notification delivery channels/cadence (23/31) · student subscription mgmt (31) · multi-org switching (30/01/34) · identity linking/merge (31) · offline/PWA (03/04/06/22/27) · Teams integration (39) · i18n (10/31) · dark/high-contrast (31) · content moderation (38) · content library/versions for 25/26 · age/guardian handling (29/31/38) · help & support.

## 6. Could-have

Feature-flag console (40) · SCIM + domain discovery (35/36) · custom admin roles (36) · audited support impersonation (40) · school branding (35).

## 7. Role onboarding flows

- **Teacher (self-service):** 29 → 32 (choose teacher, create org/workspace) → first class → 33 invite students → 01
- **Teacher (invited by school):** invite email → 30 review school/role → 29 authenticate/verify → profile → 01 assigned class (must NOT create a second org)
- **Student (independent):** 29 → invisible personal workspace → 10 preferences + target → 13 placement → 03
- **Student (invited/code):** invite/code → 30 preview class → authenticate or register → accept membership → 10 consent/preferences → optional 13 → 03
- **School admin:** 29/Entra SSO → 32 create or claim org → billing/seats → SSO/domain policy → import/create teachers+classes → 34

Only self-service owners or provisioned admins create organizations; invitees always join an existing one.

## 8. Independent feedback (reviewer's take)

1. **Identity/tenancy first** — every teacher→student flow depends on it; agree with the audit.
2. **One identity, scoped memberships** — role switching = switching authorized workspaces, never UI-only. The demo's hardcoded "Ahmed K."/"Nancy Okafor" profile chips become real user objects bound to the session.
3. **School admin ≠ platform admin** — tenant-scoped vs cross-tenant; don't design one "admin" role.
4. **Reusable state system** — loading/empty/denied/expired/partial-success/AI-failure designed once, applied everywhere.
5. **Privacy + AI economics from day one** — recording consent, retention, token budgets, seats, audit trails are core product controls, not back-office polish.
6. **Build order for mockups:** 29 → 30 → 31 → 32 → 33 (the account/identity/onboarding spine) unblocks everything; 34–38 (school admin suite) comes after; 39–40 last.
