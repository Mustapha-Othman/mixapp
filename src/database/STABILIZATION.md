# Phase 3.5 Stabilization Review

## Extracted Service Architecture

- `database.js` remains the public facade and owns Prisma lifecycle, schema/runtime migration, Electron/media dependencies, and high-risk financial workflows.
- Extracted services do not import `database.js`, do not create Prisma clients, and receive Prisma plus explicit dependencies from the facade.
- Current service dependencies flow one way: service modules import only `src/database/utils.js` or Node/package utilities where required.
- No circular dependencies were found among extracted services.

## Findings

- Customer listing/detail remains coupled to repairs, invoices, sales, debts, and loyalty enrichment. This preserves existing behavior but makes customer extraction higher-coupling than pure CRUD services.
- Category validation helpers are intentionally shared back into inventory and expense write paths. The write paths remain in `database.js` because they touch item/category links and expense records.
- Technician and supplier services duplicate small pagination/sort helpers also present in customer/audit code. This is a cleanup candidate, not a behavioral risk.
- User management and auth are separated, but both still share password hashing/validation through explicit injection from `database.js`.
- Repair service catalog extraction is bounded to catalog list/create/update. Repair job service usage, invoice sync, and repair profitability remain in `database.js`.
- Customer search now guards ID filtering with `Number.isSafeInteger` so large numeric phone-like searches cannot overflow Prisma integer handling.
- Inventory Phase 4A extracted only read-only and pure helpers: type/SKU normalization, inventory filter builders, list DTO mapping, category attachment for response shaping, and list/POS/barcode-SKU lookup queries.

## Facade Compatibility

- Existing `database.js` export names remain in place for extracted domains.
- Facade wrappers delegate to services without changing caller signatures.
- Smoke coverage exercises extracted domains through `database.js`, not by importing services directly.
- Inventory callers still use `database.js`; read-only inventory exports delegate to `src/database/inventory/*`.

## Dependency Risks

- Inventory core is tightly coupled to category validation, supplier lookup, stock adjustment logs, image media handling, audit logging, CSV import/export, sales, repair parts, returns, purchase receiving, and reporting.
- Stock valuation depends on `costPrice`, `unitCost`, `InventoryAdjustment`, `DamagedStock`, `StockAdjustmentLog`, `PurchaseOrderItem`, `SaleItem`, and `RepairJobPart`.
- Purchase receiving updates inventory quantity/cost and supplier purchase state in one transaction; it should remain intact until stock movement abstractions and regression tests are stronger.
- Inventory write paths still modify quantity, cost, category links, stock logs, audit logs, image media, and supplier/purchase state from `database.js`; these remain the main circularity and regression risks.

## Phase 4 Inventory Readiness

Readiness score after Phase 4A: 5/10.

Full inventory extraction remains NO-GO. The read-side helper boundary is cleaner, but stock mutation, valuation, supplier accounting, repair parts, sales deductions, returns, reporting, and audit-trail workflows remain coupled.

Recommended order:

1. Add parity tests for inventory list/search/filter/sort/category/POS/barcode-SKU lookup behavior.
2. Extract additional media-free inventory validation only if it remains pure and does not make write decisions.
3. Extract stock movement abstractions only after dedicated stock movement, valuation, and audit-trail tests are added.
4. Extract inventory item create/update/delete with transaction-level regression tests.
5. Extract purchase receiving only after supplier accounting and valuation tests are expanded.

Do not start with stock adjustment, damaged stock, purchase receiving, repair part stock consumption, sales stock decrement, returns, or valuation/report logic.
