# LinguaLoop — Multi-Specialist Design & UX Review

**Date:** 2026-08-07
**Method:** Four parallel review agents — Frontend Engineer, UX/IA, Visual Designer, AI/Product — each audited the app (`apps/web`, `packages/*`) against the 31 mockups (`docs/design`).

## Verdict
Tokens are faithfully ported (shadow-glass, shadow-pop, skill colors, Lexend/Inter all match). Fidelity loss is in **application**: skill colors collapse to primary, radius collapses to `rounded-xl`, type degrades to Inter off-headings, and several flows end in dead ends.

## Frontend Engineer — top findings
| # | SEV | Issue | Fix |
|---|-----|-------|-----|
| F1 | High | Logout `void logoutAction()` never redirects — button appears dead | Redirect to `/login` after success |
| F2 | High | Every server-action await lacks try/finally → stuck "Saving…" on error | try/finally wrapper or `useActionState` |
| F3 | Med-High | `window.location.reload()` after item save — loses state | Return the saved row; update local state |
| F4 | Med-High | Modal & mobile drawer: no dialog semantics, focus trap, Escape, scroll lock | One reusable Modal/Drawer component |
| F5 | Med | Unlabeled controls (`htmlFor`/`id` missing) and icon buttons without `aria-label` | a11y sweep |
| F6 | Med | SkillBadge contrast fails WCAG AA: Listening ~1.9:1, Writing ~2.3:1 | Dark variants for text use |
| F7 | Med | `as never` casts + unguarded `JSON.parse` of DB columns can kill pages | `safeJson` + skill parser everywhere |

## UX/IA — top findings
| # | SEV | Issue |
|---|-----|-------|
| U1 | P0 | **Learner loop is a dead end** — capture saves items; nothing practices them; progress never updates from sessions |
| U2 | P0 | **Drafts are unrecoverable** — builder cards aren't links; no edit route for lessons/tests |
| U3 | P0 | **"Publish → see student result" hits a wall** — no attempt list, no manual-grading queue, no Reports |
| U4 | P1 | "Take the attached test" shows an arbitrary class test (no lesson↔test relation) |
| U5 | P1 | "+ Add lesson" CTA routes to capture which creates no lesson |
| U6 | P1 | New teacher: roster empty with no invite-code CTA, no create-class flow |
| U7 | P1 | Target hardcoded "IELTS 6.5" ignores saved goals; no placement path |
| U8 | P2 | Test runner: no countdown/progress; result hierarchy inverted ("Back home" outranks "See progress") |
| U9 | P2 | Level Schemes: no empty state; per-skill editor promised but missing |

## Visual Designer — top findings
| # | SEV | Issue |
|---|-----|-------|
| V1 | High | Test question chip hardcodes Reading-blue for every skill |
| V2 | High | Level bars all `bg-primary` — mockup uses per-skill fill + tinted track |
| V3 | High | Raw `glass-card` classNames render unstyled (no such class in app) |
| V4 | Med | Review-item dots `bg-primary` instead of `SkillDot` (never used!) |
| V5 | Med | Chips: active = solid primary; mockup = per-aspect tinted with color dot |
| V6 | Med | GlassCard `rounded-xl` vs mockup `rounded-2xl`; `p-6` on large cards |
| V7 | Med | Raw CTA links lack the press animation (`active:translate-y-[4px]`) |
| V8 | Med | Auth CTA: pill `rounded-full` + larger text in mockup vs square 12px in app |
| V9 | Med | No `[data-weight="fill"]` rule → active nav icons render outline weight |
| V10 | Med | Type scale off-headings renders Inter instead of Lexend |

## AI/Product — top findings
| # | SEV | Issue |
|---|-----|-------|
| A1 | High | Capture persists items **before** student reviews — no preview/edit/undo |
| A2 | High | Teacher AI replaces title/items with only `confirm()` — no undo; mixed-level lessons |
| A3 | Med-High | Fallback "work" bank hijacks unknown topics ("jazz" → deadline vocab; hardcoded distractors) |
| A4 | Med-High | Stopword list too small → "because"/"don't" become vocab items; `f2` = frequency, not meaning |
| A5 | Med | No retry policy (429/5xx → silent fallback); `entry.error` never set; cost price hardcoded |
| A6 | Med | `gradeWriting`/`generateExercise` exist but are completely unwired |
| A7 | Med | Duplicate notifications + items on repeat parses |

## Status of fixes
Quick wins implemented and shipped in the follow-up commit; larger items (practice player, manual-grading queue, draft edit routes, real timer, dialog primitive) are tracked as next-sprint work.
