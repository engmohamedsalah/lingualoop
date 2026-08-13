# LinguaLoop — Design & UX Review (App)

**Date:** 2026-08-07
**Method:** GPT agent (codex) review of the 31 mockups + built app (223K-token audit), then fixes implemented and verified.
**Verdict:** Visual foundation is strong — mockups and app consistently use the Stitch palette (`#ab3500`/`#ff6b35`), Lexend/Inter, glass cards, and skill colors. UX fidelity was weaker; the issues below were fixed in this pass.

## Fixed (with the GPT review)

| Area | Issue found | Fix |
|---|---|---|
| Navigation | Active state was hard-coded to Home/Dashboard; no mobile nav | Shell now derives active state from the pathname; mobile drawer with menu button; `aria-current` per item |
| Teacher IA | Only create-only builders, no indexes; dashboard rows inert | New **Lessons** and **Tests** index pages (`/teach/lessons`, `/teach/tests`) with status, counts, attempts and "New" CTAs; nav grouped as Item Library · Lessons · Tests |
| Vocabulary | "My Lessons" said "Everything you've captured" while showing teacher lessons | Student copy now: "Lessons your teacher shared with your class" — "lesson" reserved for teacher content |
| Settings | Log out buttons inside forms would submit the form | `type="button"` on both student and teacher logout |
| Privacy | Consent toggles were cosmetic / unhydrated | Consent values hydrated from DB, persisted via hidden fields on save |
| Teacher settings | Reused student form with learner goals; unpersisted toggle | Dedicated teacher settings (profile + My Class + invite code); toggle removed |
| AI UX | "no API key" jargon; silent replace; could stick on "Thinking…" | "Basic extraction" copy; confirm-before-replace; try/catch with retryable error |
| Publishing | Lessons defaulted to publish-now; re-click duplicated | Draft-first default, disabled after save ("Saved ✓") |
| Levels | Conflicting defaults (Home B1 vs Progress A1) | Both show "Not set" until a level exists |
| Tests | No submit confirmation, no answered indicator | Confirm dialog + "X of N answered" counter; inline error instead of silent redirect |
| Admin | Buried, claimed scope it didn't show | Admins land on `/admin`; "Overview only" label; roadmap cards marked planned |
| States | No route-level loading/error | `loading.tsx` skeletons + `error.tsx` recovery page |
| Filters | Item Library exposed only 6 of 9 aspects | All 9 aspects filterable |

## Still open (tracked, larger efforts)

- **Learner loop completion:** capture → review/edit extraction → today's plan → practice → progress (currently capture saves immediately; review queue items are not yet clickable practice)
- **Teacher flow depth:** draft autosave, recipient/due-date steps, preview before publish, lesson↔test explicit relation
- **Auth depth:** SSO, email verification, join-code onboarding, placement (mockups 29–30 exist; app uses demo enrollment)
- **Test integrity:** real countdown timer + auto-submit; provisional-score state for teacher-reviewed questions
- **Accessibility pass:** shared dialog primitive, `aria-invalid`, focus rings
- **Consent protection:** dirty-field tracking + separate save for privacy
- **Hard-coded demo identity:** Nancy/Morning Cohort/IELTS 6.5 are seeded demo data — real onboarding replaces them

See `docs/superpowers/specs/2026-08-07-project-spec.md` for the architecture these belong to.
