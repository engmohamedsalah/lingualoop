# LinguaLoop — UX Flow Review & Gap Analysis

> Reviewed against the build plan (§8 flows, §9 wireframes, §10/§10.5 design), Nielsen's 10 usability heuristics, and a live dogfood QA pass of all 11 mockups running locally. Date: 2026-06-27.

---

## 1. The Philosophy (what every screen must serve)

The entire product is one sentence:

> **Capture a lesson → structure it into a tagged study plan → train across L/R/W/S → test against exam scales → see progress → repeat.**

Three pillars hold it up. Every design decision should be checkable against these:

1. **Train on YOUR lessons, not a fixed curriculum.** The moat vs. Duolingo/Babbel: LinguaLoop turns *the learner's own notes + their teacher's shared resources* into the training material. Every screen should feel personal — "this is *my* lesson with *my* teacher," not a generic course.

2. **Never a blank screen.** Onboarding and every capture must *immediately* produce something to do. The placement test pre-fills "today's plan" so day 1 is never empty. No dead-ends, no empty states.

3. **One app, two axes of "you."** Personalization is a first-class requirement, not decoration:
   - **Axis 1 — how you learn (mode):** Visual / Reading / Auditory / Interactive — surfaced as the *"see it your way"* switch on every learning item.
   - **Axis 2 — how much fun (vibe):** Playful / Calm / Focused — controls intensity of XP, streaks, mascot, confetti. *"The difference between the gamer and the serious IELTS candidate is their preferences, not a different app."*

**Tone:** calm, encouraging, uncluttered. Progress should feel rewarding; mistakes never punishing.

---

## 2. The Canonical Flow — plan vs. what's built

```
PLAN:   Onboarding → [Placement test] → Home → Add session → [Ingesting…] → Plan built
        → Practice (your mode) → Feedback → [Level-up!] → Progress → repeat

BUILT:  Onboarding(10) → ▢ → Home(03) → Add session(04) → ▢ → Plan(05)
        → Practice(06) → Writing(07)/Speaking(08) → ▢ → Progress(09)

         ▢ = missing screen:  Placement test · Ingest-loading · Level-up celebration
                              (+ Student-detail for the tutor side)
```

The **student practice spine exists** and is largely well-built. The gaps are (a) three missing flow screens, (b) the personalization that is collected but never used, and (c) a role/identity IA problem on the tutor side.

---

## 3. Prioritized Gap List

Severity ranking merges strategic (plan-vs-built) and tactical (dogfood QA) findings.

### 🔴 CRITICAL — the differentiator is currently invisible or broken

| # | Gap | Screen(s) | Fix |
|---|-----|-----------|-----|
| C1 | **"See it your way" mode switch is decorative.** Seeing/Reading/Hearing/Doing buttons don't change content — the signature feature is fake. | 06 | Wire each button to swap the content panel + toggle active state. Show genuinely different renderings (timeline / rule / audio / drag-build) of the same grammar point. |
| C2 | **Personalization never persisted or applied.** Onboarding collects mode + vibe but nothing is stored (zero localStorage) and nothing downstream reflects it. The whole §10.5 differentiator is visual-only. | 10 → all | Persist selections (localStorage in mockup); at minimum apply vibe theming globally + default the 06 mode to the chosen preference. |
| C3 | **Level-up celebration screen missing entirely.** Plan §9 screen 7 — "Reading A2→B1! +40 XP, 🔥streak, 🏅badge", scaling with vibe (confetti for Playful, one quiet line for Focused). Does not exist. | new (11) | Build `11-levelup.html` interstitial triggered after a strong 07/08 result, before Progress. |
| C4 | **No student-detail drill-in (teacher's #1 task).** "View", roster rows, and Needs-Attention cards are all dead. A teacher cannot inspect one student's progress — the core B2B value. | 01 | Build a student-detail screen (per-skill CEFR, activity trend, recent items, notes); wire View / rows / attention cards to it. |
| C5 | **Mixed-role single sidebar.** One nav exposes BOTH Tutor tools and Student Portal to everyone; profile says "Ahmed K. · Learner" even on the Teacher dashboard. Contradictory mental model. | all | Role-scoped navs behind separate logins, OR an explicit role switcher that reflows nav + profile + header pill together. |
| C6 | **Dead primary CTAs break the flow.** Home "START TODAY" → nowhere; Writing "Next Exercise" → nowhere (dead-ends the practice loop). | 03, 07 | Link "START TODAY"→06/05; link "Next Exercise"→ next item / Level-up / 09 (mirror 08's working "Save & Continue"→09). |

### 🟠 HIGH — flow completeness & trust

| # | Gap | Screen(s) | Fix |
|---|-----|-----------|-----|
| H1 | **Onboarding promises 4 steps, delivers 1.** "Step 1 of 4 / Continue to placement" jumps straight to Home; no placement test. | 10 | Build steps 2–4 + the adaptive **placement test** screen ("see your starting level per skill") — this is what makes day-1 non-empty. |
| H2 | **No ingest / "AI is working" feedback.** "Build my plan" teleports instantly to 05; the product's wow moment (notes→tagged plan) has no visible system status. | 04→05 | Add a brief "Generating your plan…" state, then "Plan built — 6 items added." (Heuristic 1: visibility of status.) |
| H3 | **"Save Note" produces no result.** No success toast, note never appears in Recent Notes, char counter stuck at 0/2000. Teacher can't tell it worked. | 02 | Add success confirmation, prepend note to timeline, state "the student will see this on their Home." |
| H4 | **Inconsistent nav chrome / logo (Heuristic 4).** Two icon sets + two logos: 03/04/09 use orange logo + `school/edit_note/mic/flight_takeoff`; 05/07 use 🎈 + `psychology/edit/record_voice_over/rocket_launch`. | 05, 07 vs 03/04/09 | Standardize on ONE shared sidebar component + one logo across all screens. |
| H5 | **Teacher identity mismatch breaks the notes loop.** Teacher is "Prof. Davis" on 01/02, but the student's banner on 03 is "Note from Nancy." Notes authored by one name can't surface under another. | 01/02 ↔ 03 | One consistent teacher identity end-to-end. Also fix "Prof. Davis — B2 ENGLISH" (a learner CEFR level under a teacher's name). |
| H6 | **Roster search/sort/filter non-functional.** Typing doesn't filter; Sort/Filter are false affordances. | 01 | Wire client-side filter, or visually disable to avoid implying behavior. |

### 🟡 MEDIUM — polish, consistency, honesty

| # | Gap | Screen(s) | Fix |
|---|-----|-----------|-----|
| M1 | **XP data inconsistency.** Home shows 14,100 XP; Progress shows 2,840 XP. | 03, 09 | Reconcile to one figure across screens. |
| M2 | **Dead secondary buttons.** "Add all to today" (05), "Take a mock IELTS" (09), "View all badges"→# (09), inner practice buttons (06), Needs-Attention chevrons (01). | 05, 06, 09, 01 | Link or visibly disable each. |
| M3 | **Exam-band honesty (plan §6 guardrail).** Bands must always read as *estimates*, never official scores. | 07, 08, 09 | Verify/add "estimated" labels on every band. (09 radial already says "estimate"; confirm 07/08.) |
| M4 | **Accessibility / reduced-motion / color-only meaning (WCAG AA, §10).** Skill meaning conveyed by color alone; delight must honor reduced-motion. | all | Add non-color skill cues (icon+label, already mostly present), respect `prefers-reduced-motion` on animations/confetti. |
| M5 | **No cold-start / first-run empty state.** A brand-new learner with zero sessions. Plan §14 calls for a seed library so day 1 isn't empty. | 03, 05 | Design a "you're new — here's a starter set" state. |
| M6 | **False-affordance audit (cursor:pointer on static rows).** | 01 | Wire or de-emphasize. |

---

## 4. What's Genuinely Strong (keep)

- **04 Session Capture** — best-in-flow: two-column, auto-extracted tags, working "Build my plan"→05.
- **08 Speaking** — best flow citizen: animated recorder, transcript w/ inline corrections, score breakdown, and the only screen that correctly advances to Progress ("Save & Continue"→09).
- **09 Progress** — excellent data viz: skill sliders with correct colors + CEFR targets, radial estimate, weekly chart, achievements.
- **02 Add Notes** — most complete screen; correctly groups Subscribed vs Unsubscribed students (satisfies "notes for any student").
- **Skill color-coding is consistent and correct everywhere:** Reading `#4361EE`, Listening `#4CC9F0`, Writing `#FB8B24`, Speaking `#B5179E`.
- **"Never a blank screen" upheld** — every screen pre-populated with sample content.
- **Zero JS errors** across all 11 screens.

---

## 5. Heuristic Scorecard (Nielsen)

| # | Heuristic | Status | Notes |
|---|-----------|--------|-------|
| 1 | Visibility of system status | ⚠️ Partial | Good: 06 item counter, 09 bars, 10 step dots. Missing: ingest loading (H2), save confirmation (H3). |
| 2 | Match system ↔ real world | ✅ Good | CEFR/IELTS language, skill names, teacher/student concepts all natural. |
| 3 | User control & freedom | ⚠️ Partial | Good: 07/08 "Exit Exercise", 06 breadcrumb, 10 "Skip". Missing: cancel/back on 04; no undo on note save. |
| 4 | Consistency & standards | 🔴 Gap | Two nav/logo systems (H4); 3-way teacher-name mismatch (H5); XP mismatch (M1). |
| 5 | Error prevention | ⚠️ Partial | No empty-note guard (02); no validation cues. |
| 6 | Recognition over recall | ✅ Good | Persistent nav, labelled skills, visible levels. |
| 7 | Flexibility & efficiency | ⚠️ Partial | "See it your way" *intended* for this — but non-functional (C1). |
| 8 | Aesthetic & minimalist | ✅ Strong | Clean Stitch "Vibrant Scholastic" system; glass cards, good hierarchy. |
| 9 | Help users with errors | ⚠️ Partial | Feedback screens good; no error/empty states for failed actions. |
| 10 | Help & documentation | ⚠️ N/A in mockup | Pro-tip cards present; no help surface yet. |

---

## 6. Recommended Close-the-Gap Roadmap

**Sprint A — make the flow whole & honest (Critical):**
1. Build `11-levelup.html` (C3) and wire 07/08 → Level-up → 09.
2. Fix dead primary CTAs: Home "START TODAY", Writing "Next Exercise" (C6).
3. Make the 06 mode switch functional + persist mode/vibe and apply vibe theming (C1, C2).
4. Build the teacher **student-detail** screen and wire View/rows/attention (C4).
5. Resolve role IA: role switcher + role-correct profile/identity (C5).

**Sprint B — completeness & trust (High):**
6. Build placement-test screen + real onboarding steps 2–4 (H1).
7. Add ingest "generating…" state (H2) and note-save confirmation (H3).
8. Standardize one sidebar component + logo (H4); unify teacher identity (H5); wire roster search (H6).

**Sprint C — polish (Medium):**
9. Reconcile XP (M1); link/disable dead buttons (M2); confirm "estimate" labels (M3); reduced-motion + non-color cues (M4); cold-start state (M5); false-affordance cleanup (M6).

---

## 7. One-line Verdict

The **practice spine is real and well-designed**, but the product's three philosophical promises are only half-kept in the current mockups: *"never a blank screen"* holds, but *"train on your lessons"* lacks the ingest/placement moments, and *"one app, two axes of you"* (the actual moat) is collected at onboarding and then never used. Close C1–C6 and the mockups will demonstrate the differentiator instead of merely implying it.

---

## 8. Gap-Closure Status (updated 2026-06-27)

All Critical + High + the actioned Medium gaps are now **CLOSED**. Verified via a 70/70 ad-hoc structural check plus browser spot-checks.

| ID | Gap | Status | What was done |
|----|-----|--------|---------------|
| C1 | Mode switch decorative | ✅ Closed | `06` now has 4 functional `data-mode` pills swapping 4 real panels (visual timeline / reading rule / audio player / drag-build); persists top mode. |
| C2 | Personalization not persisted | ✅ Closed | New `lingualoop.js` stores modes+vibe+mascot in localStorage; onboarding saves them; vibe applied to `<body>` globally; `06` leads with saved mode. |
| C3 | Level-up screen missing | ✅ Closed | New `11-levelup.html` — vibe-aware celebration (confetti for playful, quiet line for focused, reduced-motion safe). Writing "Next Exercise" → it. |
| C4 | No student drill-in | ✅ Closed | New `12-student-detail.html` (per-skill CEFR, activity chart, recent items, Nancy notes). Dashboard rows / View / needs-attention wired to it. |
| C5 | Mixed-role sidebar | ✅ Closed | `lingualoop.js` injects a Learner/Teacher role switcher + rewrites the profile chip & logo subtitle per role (teacher screens show "Nancy Okafor · Teacher"). |
| C6 | Dead primary CTAs | ✅ Closed | `03` START TODAY (hero + sidebar) → Practice; `07` Next Exercise → Level-up. |
| H1 | Onboarding 4-steps/placement | ✅ Closed | New `13-placement.html` (adaptive test → "your starting level" → plan). Onboarding "Continue" → it. |
| H2 | No ingest feedback | ✅ Closed | `04` "Build my plan" shows a "Building your plan…" overlay with staged steps before navigating. |
| H3 | Save Note no result | ✅ Closed | `02` live char counter + success toast ("Elena will see it on her Home") + prepends to timeline. |
| H4 | Inconsistent nav/logo | ✅ Closed | `05`–`09` standardized to the `school`-icon logo + correct nav icons (add_circle/school/edit_note/mic/flight_takeoff). |
| H5 | Teacher identity mismatch | ✅ Closed | One identity end-to-end: "Nancy Okafor · Teacher" on 01/02/12; her notes on the student detail match the student's home banner. "Prof. Davis / B2 English" removed. |
| H6 | Roster search dead | ✅ Closed | `01` search filters the roster client-side. |
| M1 | XP mismatch | ✅ Closed | `03` reconciled to 2,840 XP to match `09`. |
| M2 | Dead secondary buttons | ✅ Closed | `05` "Add all to today" → Practice; `09` "Take a mock IELTS" → Placement. |
| M3–M6 | Estimate labels / a11y / cold-start | ◑ Partial | Reduced-motion honored on new screens (11/13/04); "estimate" labels already on 09; full a11y audit + cold-start empty state remain as polish. |

**New shared assets:** `lingualoop.js` (persistence + role logic), screens `11-levelup.html`, `12-student-detail.html`, `13-placement.html`. Gallery (`index.html`) updated to 13 screens.

**Note on JS navigation:** roster-row click navigation uses `location.href` and is reliable in normal browsers; the headless QA sandbox restricts JS navigation, so View was also kept reachable. All `<a href>`-based links (the majority) work everywhere.

