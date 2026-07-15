import assert from "node:assert/strict";
import { redactCashierSensitiveData, restrictCashierInventoryFilters } from "../src/main/cashierDataPolicy.js";

const createdAt = new Date("2026-07-14T00:00:00.000Z");
const payload = {
	createdAt,
	inventory: [{ id: 1, name: "Phone", costPrice: 400, sellPrice: 650 }],
	sale: {
		items: [{ inventoryItemId: 1, unitPrice: 650, unitCost: 400, subtotal: 650 }],
	},
	invoice: {
		repairJob: {
			estimatedCost: 1_100,
			finalCost: 1_100,
			laborCost: 200,
			partsCost: 900,
			parts: [{ repairJobId: 8, partName: "Screen", unitCost: 900, inventoryCost: 600 }],
			services: [{ name: "Install", unitPrice: 200, internalCost: 80 }],
		},
	},
	dashboard: {
		todayRevenue: 650,
		todayProfit: 250,
		todayProfitMarginPercent: 38.46,
		totalInventoryValueCost: 400,
		totalInventoryValueRetail: 650,
	},
	report: {
		actualCost: 400,
		grossCogs: 400,
		grossMarginPercent: 38.46,
		inventoryLossExpense: 25,
		netCogs: 400,
		grossProfit: 250,
		stockCostValue: 400,
		expectedSaleValue: 650,
	},
};

const redacted = redactCashierSensitiveData(payload);

assert.equal(redacted.createdAt, createdAt);
assert.deepEqual(redacted.inventory, [{ id: 1, name: "Phone", sellPrice: 650 }]);
assert.deepEqual(redacted.sale.items, [{ inventoryItemId: 1, unitPrice: 650, subtotal: 650 }]);
assert.deepEqual(redacted.invoice.repairJob.parts, [{ repairJobId: 8, partName: "Screen", unitCost: 900 }]);
assert.deepEqual(
	{
		estimatedCost: redacted.invoice.repairJob.estimatedCost,
		finalCost: redacted.invoice.repairJob.finalCost,
		laborCost: redacted.invoice.repairJob.laborCost,
		partsCost: redacted.invoice.repairJob.partsCost,
	},
	{ estimatedCost: 1_100, finalCost: 1_100, laborCost: 200, partsCost: 900 },
);
assert.deepEqual(redacted.invoice.repairJob.services, [{ name: "Install", unitPrice: 200 }]);
assert.deepEqual(redacted.dashboard, { todayRevenue: 650, totalInventoryValueRetail: 650 });
assert.deepEqual(redacted.report, { expectedSaleValue: 650 });
assert.deepEqual(restrictCashierInventoryFilters({ sortBy: "costPrice", sortOrder: "desc" }), {
	sortBy: "sellPrice",
	sortOrder: "desc",
});
assert.deepEqual(restrictCashierInventoryFilters({ sortBy: "name" }), { sortBy: "name" });

console.log("Cashier cost visibility policy checks passed.");
