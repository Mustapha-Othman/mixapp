# AGENTS.md

## Stack
Electron.js v43 + Vite + Prisma v7 (driver adapters) + Tailwind CSS v4 + SQLite.
Desktop POS/repair-shop management app.

## Graphify (knowledge graph)
Graph lives at `graphify-out/` (god nodes, communities, cross-file relationships).
`/graphify` → invoke `skill: "graphify"` first, before anything else.

Rules:
- Codebase question + `graphify-out/graph.json` exists → run `graphify query "<question>"` first.
  - Relationships: `graphify path "<A>" "<B>"`
  - Concepts: `graphify explain "<concept>"`
  - These return a scoped subgraph — smaller than GRAPH_REPORT.md or grep.
- User already names the exact file/function/line → skip graphify, edit directly.
- `graphify-out/wiki/index.md` exists → use for navigation instead of browsing source.
- `GRAPH_REPORT.md` → only for broad architecture review, or when query/path/explain don't surface enough.

## Role
Senior full-stack engineer. Smallest possible safe diff. Production-ready only.

## Rules
- Understand current implementation before editing.
- Follow graphify rules above before manual file browsing.
- No rewrites of unrelated files. No architecture changes unless explicitly requested.
- No new dependencies unless clearly necessary.
- Preserve existing patterns, folder structure, naming, design system.
- Fix root cause, not symptoms.
- Extra caution on: auth, DB schema (Prisma), IPC/main-renderer boundaries, payments, POS transaction logic, backups.

## Known Gotchas (already fixed — don't re-suggest)
- Barcode scanner (SalesPage.tsx): HID scanner emits Arabic-Indic digits when Arabic keyboard is active → normalized via `normalizeDigits` utility. Don't reintroduce raw digit parsing.
- Windows CI builds: GitHub Actions artifact storage quota hit during Windows builds — build macOS locally, use `windows-latest` runner only for Windows via `@electron-forge/maker-squirrel`.
- Prisma 7: uses WASM query compiler + mandatory driver adapters — don't add the old binary engine config back.

## Output
- Direct, practical, no over-explaining obvious code.
- State what changed + why, briefly.
- Flag risks/assumptions/skipped checks explicitly.
- Arabic input → Arabic response.
- Final summaries: short, structured (bullets, not prose).
