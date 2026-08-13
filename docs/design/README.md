# LinguaLoop — Design Mockups

High-fidelity, **interactive HTML mockups** for LinguaLoop — an English-learning (IELTS prep) web app built on the Google Stitch *"Vibrant Scholastic"* design system.

## 🌐 Live preview (GitHub Pages)
**https://engmohamedsalah.github.io/lingualoop/design/**

The gallery (`design/index.html`) links to all 31 screens across two apps.

## What's inside

```
docs/
├── design/              ← this folder: the mockups (31 screens + index gallery + lingualoop.js)
│   ├── stitch-screens/  ← original Stitch exports + the build plan (01_lingualoop-build-plan.md.html)
│   ├── lingualoop-mockups.zip
│   └── .stitch-key
├── reviews/             ← UX-REVIEW.md + CONSISTENCY-AUDIT.md
└── superpowers/specs/   ← product-shell gap audit + project spec + implementation plan
```

### Two apps · 31 screens
- **Student Portal (16):** Home, Session Capture, Study Plan, Practice Modes, Writing, Speaking, Progress, Onboarding, Level-Up, Placement, **Student Test**, **Account &amp; Settings** + the **Living-Lesson** layer (My Lessons, Lesson Detail, Language Review, Notifications).
- **Teacher App (13):** Dashboard, Add Notes, Student Detail, Students, Messages, Leaderboard, Challenges, Assignments, Reports, Add Language Items, **Lesson Builder**, **Test Builder**, **Level Schemes**.
- **Sign-in &amp; onboarding (2):** **Auth &amp; Recovery (29)**, **Join class / workspace switch (30)**.

## Design system
- **Type:** Lexend (headings) + Inter (body)
- **Color:** primary `#ab3500`, primary-container `#ff6b35`; skill colors Reading `#4361EE` · Listening `#4CC9F0` · Writing `#FB8B24` · Speaking `#B5179E`
- **UI:** glass cards, bento grid, blur-blob accents, Material Symbols
- **Stack:** standalone HTML + Tailwind CDN (inline config) — no build step

## Run locally
Just open `index.html` in a browser, or:
```bash
cd docs/design
python -m http.server 9000
# → http://localhost:9000/
```

## Notes
These are **static mockups** — interactions (toggles, flashcards, toasts, filters) are client-side demos; no backend. Exam bands are shown as *estimates*, never official scores.
