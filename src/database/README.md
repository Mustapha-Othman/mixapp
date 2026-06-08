# Database Domain Extraction

`src/database.js` remains the backward-compatible public API for main-process IPC handlers and scripts.
Low-risk domain behavior is delegated to service modules that receive the active Prisma client and explicit dependencies.

Phase 3.5 stabilization findings and inventory readiness notes are tracked in `STABILIZATION.md`.

## Extracted Modules

- `settings/settingsService.js`: application settings read/update and settings audit events.
- `auth/authService.js`: login, account lockout handling, password hash verification helpers, and sanitized auth responses.
- `users/userService.js`: app-user listing, profile lookup, create/update/disable, role management, and admin safety checks.
- `customers/customerService.js`: customer CRUD, customer search/list enrichment, detail history aggregation, and customer audit events.
- `catalogs/categoryService.js`: inventory category CRUD, expense category CRUD, category lookup rows, and pure category validation/resolution helpers.
- `catalogs/repairServiceCatalogService.js`: repair service catalog list/create/update and service catalog validation only.
- `inventory/inventoryValidation.js`: pure inventory type normalization, Arabic-aware SKU generation, and read-only unique SKU lookup.
- `inventory/inventoryFilters.js`: inventory search, category, supplier, type, stock-state, sorting, and SQL filter builders for read paths.
- `inventory/inventoryMapper.js`: inventory list/read DTO mapping, supplier shaping, and display stock-status derivation.
- `inventory/inventoryLookupService.js`: read-only inventory list/search/POS/barcode-SKU lookup functions and category attachment for response shaping.
- `inventory/stockAdjustmentService.js`: manual stock adjustment and physical inventory-count adjustment writes, including their validation, transaction wrapper, stock log call, low-stock alert call, audit payloads, and inventory-adjustment DTO mapping.
- `technicians/technicianService.js`: technician CRUD and technician list/search behavior only.
- `suppliers/supplierService.js`: supplier CRUD and supplier list/search/profile fields only.
- `audit/auditService.js`: audit context, timestamp formatting, hash-chained audit writes, audit filters, audit summaries, export mapping, and cashier activity dashboard.
- `utils.js`: shared low-level normalization and conversion helpers.

## Responsibilities Still In `database.js`

- Prisma client lifecycle, runtime database path resolution, bootstrap restore, backups, schema verification, and runtime schema patching.
- Inventory write behavior, repair, invoice, refund, debt, electronic service, and reporting/accounting behavior.
- Inventory stock movement, quantity updates, category-link application during item writes, stock valuation, and inventory reporting.
- Inventory item create/update/delete, damaged stock writes, generic stock log helper, purchase receiving, repair part consumption, sales deductions, returns, and CSV import remain in `database.js`.
- The generic `createStockAdjustment` helper remains in `database.js` because it is shared by sales, repairs, returns, damaged stock, inventory CRUD, and import/write paths; only the manual stock adjustment and inventory-count adjustment callers moved to `inventory/stockAdjustmentService.js`.
- Expense writes, expense receipt media, expense reporting, and profit calculations.
- Repair job service usage, repair pricing sync, invoice sync, repair profitability, repair parts, and all repair accounting behavior.
- Supplier purchase orders, purchase payments, supplier debt, inventory receiving, stock valuation, and all supplier accounting behavior.
- Technician repair assignment, repair revenue, commission, clawback, and performance calculations.
- Default data seeding that crosses domains, including default users, settings, and walk-in customer setup.
- Backward-compatible exported functions used by IPC handlers and scripts.

## Dependency Direction

- `database.js` imports services and passes `prisma` into them.
- Services do not create Prisma clients and do not import Electron APIs.
- User, technician, and supplier services receive dependencies explicitly and do not call across domains.
- Category services expose validation/lookup helpers that inventory and expense write paths call from `database.js`; the writes themselves remain in the facade.
- Repair service catalog receives `roundMoney` as an explicit dependency and does not call repair job, invoice, or accounting functions.
- Customer extraction calls back into existing debt and loyalty helpers, keeping accounting calculations inside `database.js`.
- Audit write calls remain available as `logDomainAction(prisma, payload)` so existing sensitive-action call sites keep the same behavior.
- Supplier CRUD is intentionally separate from supplier accounting: purchase and debt flows still read `Supplier` from `database.js`.
- Inventory helper modules are not allowed to import reports, accounting, repairs, invoices, refunds, or debts; they receive `prisma` from `database.js` and are limited to read-only queries or pure DTO/validation helpers.
- `inventory/stockAdjustmentService.js` receives audit, stock-log, low-stock, enum, and rounding dependencies from `database.js`; it does not import reports, accounting, purchases, repairs, invoices, refunds, debts, Electron APIs, or Prisma clients.

## Future Candidates

- Extract WhatsApp messaging after media path and audit dependencies are isolated behind explicit service boundaries.
- Extract electronic-service provider/catalog reference management only after separating it from transaction and settlement accounting.
- Extract non-financial enum/config bootstrap helpers after schema initialization dependencies are reduced.
- Continue inventory extraction only after stock movement, valuation, purchase receiving, repair parts, sales deductions, returns, report parity, and audit-trail regression tests are strong enough to protect accounting behavior.

## Inventory Read-Only Parity Coverage

- `yarn test:inventory:readonly-parity` runs `scripts/test-inventory-readonly-parity.mjs` against an isolated temporary SQLite database through the public `src/database.js` facade.
- Coverage includes inventory list shape, search by name/SKU/brand, current barcode behavior through POS search and exact barcode/SKU lookup, name and quantity sorting, pagination, category and linked-category filters, supplier filters, inventory type filters, low/out/refill stock states, stock counts, POS product list behavior, category attachment, and DTO compatibility.
- Current public read-only behavior does not support active/inactive filtering or cost/price sorting in `getInventory`; the parity test documents those as unsupported instead of adding behavior.
- Inventory readiness after this guardrail is 6/10. Full Inventory CRUD/stock extraction remains NO-GO until write-path parity covers stock movement logs, valuation, purchase receiving, repair part consumption, sales deductions, returns, accounting/report invariants, and audit trails.
- Extract repairs, invoices, refunds, debts, and reports last because they share accounting and reporting invariants.
