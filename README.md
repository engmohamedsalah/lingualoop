# LinguaLoop — Design Mockups

High-fidelity, **interactive HTML mockups** for LinguaLoop — an English-learning (IELTS prep) web app built on the Google Stitch *"Vibrant Scholastic"* design system.

## 🌐 Live preview (GitHub Pages)
**https://engmohamedsalah.github.io/lingualoop/design/**

The gallery (`design/index.html`) links to all 24 screens across two apps.

## What's inside

```
docs/
├── design/      ← the mockups: 24 screens + index gallery + lingualoop.js
└── reviews/     ← UX-REVIEW.md + CONSISTENCY-AUDIT.md
```

### Two apps · 24 screens
- **Student Portal (14):** Home, Session Capture, Study Plan, Practice Modes, Writing, Speaking, Progress, Onboarding, Level-Up, Placement + the **Living-Lesson** layer (My Lessons, Lesson Detail, Language Review, Notifications).
- **Teacher App (10):** Dashboard, Add Notes, Student Detail, Students, Messages, Leaderboard, Challenges, Assignments, Reports, Add Language Items.

## Design system
- **Type:** Lexend (headings) + Inter (body)
- **Color:** primary `#ab3500`, primary-container `#ff6b35`; skill colors Reading `#4361EE` · Listening `#4CC9F0` · Writing `#FB8B24` · Speaking `#B5179E`
- **UI:** glass cards, bento grid, blur-blob accents, Material Symbols
- **Stack:** standalone HTML + Tailwind CDN (inline config) — no build step

## Run locally
Just open `docs/design/index.html` in a browser, or:
```bash
cd docs/design
python -m http.server 9000
# → http://localhost:9000/
```

## Notes
These are **static mockups** — interactions (toggles, flashcards, toasts, filters) are client-side demos; no backend. Exam bands are shown as *estimates*, never official scores.
