# LinguaLoop

English-learning app where students train on **their own lessons** — notes they capture plus content their teacher shares — with progress measured against CEFR/IELTS scales.

## Repository layout

```
├── apps/
│   └── web/                  # Next.js (App Router) application — student + teacher + auth
├── packages/
│   ├── types/                # Shared TypeScript contracts (API + domain types)
│   ├── db/                   # Prisma schema + client (SQLite locally, Postgres in prod)
│   ├── ai/                   # LLM jobs: parse_notes, generate_exercise, grade, teacher prep
│   └── ui/                   # Design tokens + primitives (Stitch "Vibrant Scholastic")
├── docs/
│   ├── design/               # The full static mockup set (31 screens) — the visual spec
│   ├── reviews/              # UX + consistency audits
│   └── superpowers/specs/    # Gap audit, project spec, implementation plan
└── (turbo.json, pnpm-workspace.yaml, package.json)
```

## Quick start

```bash
pnpm install
pnpm --filter @lingualoop/db db:push   # create local SQLite schema
cp apps/web/.env.example apps/web/.env # add ANTHROPIC_API_KEY (optional; app falls back without it)
pnpm dev                               # http://localhost:3000
```

## Documentation

- **Visual spec:** `docs/design/` (open `index.html` for the gallery)
- **Product shell gap audit:** `docs/superpowers/specs/2026-08-07-product-shell-gaps.md`
- **Project spec:** `docs/superpowers/specs/2026-08-07-project-spec.md`
- **Implementation plan:** `docs/superpowers/specs/2026-08-07-implementation-plan.md`

## Design system (Stitch "Vibrant Scholastic")

- Type: Lexend (headings) + Inter (body)
- Primary `#ab3500` · primary-container `#ff6b35`; skills: Reading `#4361EE` · Listening `#4CC9F0` · Writing `#FB8B24` · Speaking `#B5179E`
- UI: glass cards, bento grid, blur blobs, Material Symbols

## License

Proprietary — **all rights reserved**. © 2026 Mohamed Salah. See [LICENSE](LICENSE).
