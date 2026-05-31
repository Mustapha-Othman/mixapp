# Uno Lite System POS (Electron + Vite + React)

Desktop POS and repair-shop management app for phone repair shops that also sell accessories and repair parts.

## Tech Stack

- Electron + Vite + React + TypeScript
- SQLite (local/offline) via `better-sqlite3` + Prisma adapter
- Tailwind CSS
- `electron-store` (POS/printer/scanner/runtime config)
- `react-router-dom`
- `react-hot-toast`
- `date-fns`
- `recharts`
- `@zxing/browser` webcam barcode scanner
- `jsPDF` + `jspdf-autotable` receipt PDF generation
- `react-hook-form` + `zod` validation

## Modules Included

- PIN authentication (Admin, Cashier, Technician) with inactivity auto-lock
- POS sales screen with:
  - product search (name/SKU/barcode)
  - HID barcode input + webcam scanner modal
  - cart quantity/price adjustments
  - per-item discounts + order discount
  - tax toggle/rate
  - customer attach + quick add
  - cash/card/mobile/split payments
  - hold/park sale + resume held sales
  - receipt PDF generation
- Inventory management:
  - CRUD products
  - stock adjust with logs
  - CSV import/export
  - barcode label generation/print
  - low-stock indicators
- Customers with purchase/repair history + loyalty points
- Suppliers + Purchase Orders (create/list/receive)
- Repairs, invoices, expenses
- Reports dashboard and analytics charts
- Settings:
  - shop/invoice data
  - scanner/printer/currency/tax/session-lock config
  - backup/restore
  - user management
- Auto-updater integration stub (`electron-updater`)

## Setup

```bash
yarn install
yarn db:push
yarn db:seed
yarn dev
```

If you ever get a native `better-sqlite3` ABI mismatch (for example `NODE_MODULE_VERSION` errors), run:

```bash
yarn rebuild:native:electron
```

## Useful Commands

```bash
yarn typecheck
yarn test:reports:scope
yarn build
yarn package
yarn build:win
yarn build:mac
yarn dist:builder:win
yarn dist:builder:mac
yarn dist:builder
yarn license:keys
yarn license:issue
yarn license:server
```

## Licensing

Offline and online activation is implemented in-app.

- Full workflow: `LICENSING.md`
- Arabic workflow: `LICENSING_AR.md`
- Main-process enforcement: `src/main/licenseManager.js`
- Renderer activation screen appears before login when license is missing/invalid.

## Default Login

- `admin` / `1234`
- `cashier` / `1111`

## Packaging

- Windows: NSIS + zip
- macOS: dmg + zip
- Linux: AppImage + deb

## Windows Build Notes

For a working Windows build of this project, run the Windows build on a Windows host (physical machine, VM, or CI runner).

This app uses native modules (`better-sqlite3`, Prisma engines). If you build `win32` artifacts on macOS/Linux, the package can include macOS/Linux binaries and fail on Windows with errors like `%1 is not a valid Win32 application`.

## GitHub Actions Windows Build

This repository includes a Windows CI workflow at `.github/workflows/build-windows.yml`.

1. Push your branch to GitHub.
2. Open `Actions` in GitHub.
3. Run `Build Windows` (or push to `main/master` to trigger automatically).
4. Download the artifact `windows-installer` from the workflow run.

## Online Updates

See [ONLINE_UPDATES.md](ONLINE_UPDATES.md) for the custom manifest-based updater release process.
