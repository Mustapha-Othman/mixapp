# Legacy Dashboard Backup

Created before the ERP dashboard redesign.

## What is included

- `src/renderer/pages/Dashboard.tsx`: previous dashboard UI and local view logic.
- `src/renderer/styles/main.css`: global style rules used by the previous dashboard.
- `src/renderer/stores/operationsStore.ts`: dashboard state contract in the renderer.
- `src/main/reportService.js`: financial dashboard data source.
- `src/main/index.js`: IPC registration for `api:dashboard:getOverview`.
- `src/preload/index.js`: preload bridge entry for dashboard data.
- `src/types/database.ts`: TypeScript dashboard data contract.

## How to restore

Copy the needed files from this folder back to the matching project paths.
For a full dashboard UI rollback, restore at minimum:

```text
legacy-dashboard/src/renderer/pages/Dashboard.tsx -> src/renderer/pages/Dashboard.tsx
legacy-dashboard/src/renderer/styles/main.css -> src/renderer/styles/main.css
```

If a future change also alters the data contract or dashboard service, restore the
matching files from `legacy-dashboard/src/main`, `legacy-dashboard/src/preload`,
`legacy-dashboard/src/renderer/stores`, and `legacy-dashboard/src/types`.

After restoring, run:

```text
yarn typecheck
```
