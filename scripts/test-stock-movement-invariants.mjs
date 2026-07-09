import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { app } from "electron";
import { createTestDiagnostics } from "./test-infra-diagnostics.mjs";

let tempDir = "";
let testDbPath = "";
const diagnostics = createTestDiagnostics("stock-movement-invariants");
diagnostics.installProcessHandlers();

let addRepairPart;
let adjustInventoryStock;
let closeDatabase;
let createCustomer;
let createDamagedStock;
let createInventoryAdjustment;
let createInventoryCategory;
let createInventoryItem;
let createPurchaseOrder;
let createRepair;
let createReturn;
let createSale;
let createSupplier;
let deleteInventoryItem;
let deleteRepairPart;
let getAuditLogs;
let getAuthUsers;
let getInventoryByCode;
let getInventoryById;
let getPurchaseOrders;
let getRepairById;
let getSaleById;
let getStockAdjustments;
let importInventoryCsvRecords;
let initializeDatabase;
let receivePurchaseOrder;
let runWithAuditContext;

const loadDatabaseFacade = async () => {
	diagnostics.log("database:import:start");
	({
		addRepairPart,
		adjustInventoryStock,
		closeDatabase,
		createCustomer,
		createDamagedStock,
		createInventoryAdjustment,
		createInventoryCategory,
		createInventoryItem,
		createPurchaseOrder,
		createRepair,
		createReturn,
		createSale,
		createSupplier,
		deleteInventoryItem,
		deleteRepairPart,
		getAuditLogs,
		getAuthUsers,
		getInventoryByCode,
		getInventoryById,
		getPurchaseOrders,
		getRepairById,
		getSaleById,
		getStockAdjustments,
		importInventoryCsvRecords,
		initializeDatabase,
		receivePurchaseOrder,
		runWithAuditContext,
	} = await import("../src/database.js"));
	diagnostics.log("database:import:done");
};

let actor = {
	id: 4242,
	username: "stock-movement-invariants-user",
	displayName: "Stock Movement Invariants User",
	role: "ADMIN",
};
const defaultAdminPin = process.env.UNOLITESYSTEM_DEFAULT_ADMIN_PIN || "1234";

const roundMoney = (value) => Math.round(Number(value || 0) * 100) / 100;
const rowsOf = (result) => (Array.isArray(result?.rows) ? result.rows : []);
const byNewestId = (left, right) => Number(right.id || 0) - Number(left.id || 0);

const withActor = (callback) =>
	runWithAuditContext(
		{
			user: actor,
			sessionId: "stock-movement-invariants-session",
			ipAddress: "127.0.0.1",
		},
		callback,
	);

const stockLogsFor = async (inventoryItemId, filters = {}) =>
	rowsOf(await getStockAdjustments({ inventoryItemId, page: 1, pageSize: 100, ...filters }));

const assertRecentAudit = async ({ action, module, search, entityId, userName = actor.displayName }) => {
	const rows = rowsOf(await getAuditLogs({ action, module, search, page: 1, pageSize: 100 }));
	const row = rows.find((entry) => (entityId == null ? true : entry.entityId === entityId));
	assert.ok(row, `Expected audit action ${action}${search ? ` matching ${search}` : ""}.`);
	assert.equal(row.userName, userName, `${action} should preserve audit user attribution.`);
	assert.ok(row.timestamp, `${action} should include a timestamp.`);
	return row;
};

const createItem = async (token, overrides = {}) =>
	createInventoryItem({
		name: overrides.name || `Stock Movement Item ${token} ${Math.floor(Math.random() * 100000)}`,
		sku: overrides.sku || `SMI-${token}-${Math.floor(Math.random() * 100000)}`,
		barcode: overrides.barcode ?? `SMB-${token}-${Math.floor(Math.random() * 100000)}`,
		category: overrides.category,
		type: overrides.type || "BOTH",
		brand: "MovementRegression",
		model: "MR1",
		costPrice: overrides.costPrice ?? 10,
		sellPrice: overrides.sellPrice ?? 25,
		quantity: overrides.quantity ?? 0,
		minQuantity: overrides.minQuantity ?? 1,
		supplierId: overrides.supplierId,
	});

const assertLogFields = (log, expected) => {
	assert.equal(log.delta, expected.delta, `${expected.label}: log delta should match quantity change.`);
	assert.equal(log.quantityBefore, expected.quantityBefore, `${expected.label}: quantityBefore should match.`);
	assert.equal(log.quantityAfter, expected.quantityAfter, `${expected.label}: quantityAfter should match.`);
	assert.equal(
		Number(log.quantityAfter) - Number(log.quantityBefore),
		Number(log.delta),
		`${expected.label}: before/after difference should equal delta.`,
	);
	assert.equal(log.reason, expected.reason, `${expected.label}: reason should remain compatible.`);
	assert.equal(
		log.userName,
		expected.userName ?? actor.displayName,
		`${expected.label}: actor attribution should persist.`,
	);
	if ("note" in expected)
		assert.equal(log.note, expected.note, `${expected.label}: note/source should remain compatible.`);
	if (expected.noteIncludes)
		assert.ok(log.note?.includes(expected.noteIncludes), `${expected.label}: note should include source.`);
	if ("referenceType" in expected)
		assert.equal(log.referenceType, expected.referenceType, `${expected.label}: referenceType.`);
	if ("referenceId" in expected) assert.equal(log.referenceId, expected.referenceId, `${expected.label}: referenceId.`);
	if ("relatedSaleId" in expected)
		assert.equal(log.relatedSaleId, expected.relatedSaleId, `${expected.label}: relatedSaleId.`);
	if ("relatedRepairJobId" in expected) {
		assert.equal(log.relatedRepairJobId, expected.relatedRepairJobId, `${expected.label}: relatedRepairJobId.`);
	}
	if ("unitCost" in expected) assert.equal(roundMoney(log.unitCost), expected.unitCost, `${expected.label}: unitCost.`);
	if ("totalCost" in expected)
		assert.equal(roundMoney(log.totalCost), expected.totalCost, `${expected.label}: totalCost.`);
};

const assertSingleMovement = async ({ label, itemId, reason, delta, action, expected = {} }) => {
	const beforeItem = await getInventoryById(itemId);
	const beforeLogIds = new Set((await stockLogsFor(itemId)).map((row) => row.id));
	const result = await action(beforeItem);
	const afterItem = await getInventoryById(itemId);
	const quantityBefore = Number(beforeItem.quantity);
	const quantityAfter = Number(afterItem.quantity);
	assert.equal(quantityAfter, quantityBefore + delta, `${label}: persisted quantity should change by delta.`);

	const newLogs = (await stockLogsFor(itemId, { reason })).filter((row) => !beforeLogIds.has(row.id)).sort(byNewestId);
	assert.equal(newLogs.length, 1, `${label}: exactly one stock log should be created.`);
	assertLogFields(newLogs[0], {
		label,
		delta,
		quantityBefore,
		quantityAfter,
		reason,
		...expected,
	});
	return { result, log: newLogs[0], beforeItem, afterItem };
};

const assertNoRollbackLeak = async ({ label, itemId, reason, action, expectedError }) => {
	const beforeItem = await getInventoryById(itemId);
	const beforeLogs = await stockLogsFor(itemId, reason ? { reason } : {});
	await assert.rejects(action, expectedError, `${label}: operation should fail.`);
	const afterItem = await getInventoryById(itemId);
	const afterLogs = await stockLogsFor(itemId, reason ? { reason } : {});
	assert.equal(afterItem.quantity, beforeItem.quantity, `${label}: quantity should rollback.`);
	assert.equal(afterLogs.length, beforeLogs.length, `${label}: no orphan stock logs should be created.`);
};

const run = async () => {
	diagnostics.log("temp-db:create:start");
	tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "uno-stock-movement-invariants-"));
	testDbPath = path.join(tempDir, "database.sqlite");
	process.env.DATABASE_URL = `file:${testDbPath}`;
	diagnostics.log("temp-db:create:done", { testDbPath });

	await loadDatabaseFacade();
	diagnostics.log("electron:whenReady:start");
	await app.whenReady();
	diagnostics.log("electron:whenReady:done");
	diagnostics.log("database:initialize:start");
	await initializeDatabase();
	diagnostics.log("database:initialize:done");

	const adminUser = (await getAuthUsers()).find((user) => user.username === "admin");
	assert.ok(adminUser?.id, "Default admin user should exist for audit attribution.");
	actor = {
		id: adminUser.id,
		username: adminUser.username,
		displayName: adminUser.displayName || adminUser.username,
		role: adminUser.role,
	};

	await withActor(async () => {
		const token = `${Date.now().toString(36)}${Math.floor(Math.random() * 100000)}`;
		const category = await createInventoryCategory({ name: `Movement Category ${token}` });
		const supplier = await createSupplier({
			name: `Movement Supplier ${token}`,
			contactPerson: "Movement Contact",
			phone: `5400${token}`,
		});

		const initialItem = await createItem(token, {
			name: `Initial Stock ${token}`,
			sku: `INIT-${token}`,
			category: category.name,
			quantity: 4,
			costPrice: 12,
		});
		const initialLog = (await stockLogsFor(initialItem.id, { reason: "RECEIVED_SHIPMENT" })).sort(byNewestId)[0];
		assertLogFields(initialLog, {
			label: "inventory CRUD initial stock",
			delta: 4,
			quantityBefore: 0,
			quantityAfter: 4,
			reason: "RECEIVED_SHIPMENT",
			note: "Initial stock",
		});
		await assertRecentAudit({
			action: "PRODUCT_CREATED",
			module: "Inventory",
			search: initialItem.name,
			entityId: initialItem.id,
		});
		await assertRecentAudit({
			action: "STOCK_RECEIVED",
			module: "Inventory",
			search: initialItem.name,
			entityId: initialItem.id,
		});

		const importSku = `IMP-MOVE-${token}`;
		const importResult = await importInventoryCsvRecords([
			{
				sku: importSku,
				name: `Import Movement ${token}`,
				category: category.name,
				quantity: 3,
				costPrice: 11,
				sellPrice: 24,
				type: "BOTH",
			},
		]);
		assert.equal(importResult.created, 1, "CSV import initial stock: one product should be created.");
		const importedItem = await getInventoryByCode(importSku);
		const importLog = (await stockLogsFor(importedItem.id, { reason: "RECEIVED_SHIPMENT" })).sort(byNewestId)[0];
		assertLogFields(importLog, {
			label: "CSV import initial stock",
			delta: 3,
			quantityBefore: 0,
			quantityAfter: 3,
			reason: "RECEIVED_SHIPMENT",
			note: "Initial stock",
		});
		await assertRecentAudit({
			action: "PRODUCT_IMPORTED",
			module: "Inventory",
			search: "CSV Import",
		});

		const manualItem = await createItem(token, {
			name: `Manual Movement ${token}`,
			sku: `MAN-${token}`,
			category: category.name,
			quantity: 10,
			costPrice: 15,
		});
		await assertSingleMovement({
			label: "manual stock increase",
			itemId: manualItem.id,
			reason: "MANUAL_CORRECTION",
			delta: 5,
			action: () => adjustInventoryStock(manualItem.id, 5, "MANUAL_CORRECTION", "phase 4d increase"),
			expected: {
				note: "phase 4d increase",
				referenceType: "manual_stock_adjustment",
				unitCost: 15,
				totalCost: 75,
			},
		});
		await assertSingleMovement({
			label: "manual stock decrease",
			itemId: manualItem.id,
			reason: "MANUAL_CORRECTION",
			delta: -3,
			action: () => adjustInventoryStock(manualItem.id, -3, "MANUAL_CORRECTION", "phase 4d decrease"),
			expected: {
				note: "phase 4d decrease",
				referenceType: "manual_stock_adjustment",
				unitCost: 15,
				totalCost: 45,
			},
		});
		await assertRecentAudit({
			action: "STOCK_ADJUSTED",
			module: "Inventory",
			search: manualItem.name,
			entityId: manualItem.id,
		});

		const countItem = await createItem(token, {
			name: `Count Movement ${token}`,
			sku: `CNT-${token}`,
			category: category.name,
			quantity: 8,
			costPrice: 20,
		});
		const countMovement = await assertSingleMovement({
			label: "inventory count adjustment",
			itemId: countItem.id,
			reason: "INVENTORY_ADJUSTMENT_OUT",
			delta: -3,
			action: () =>
				createInventoryAdjustment({
					inventoryItemId: countItem.id,
					actualQuantity: 5,
					reason: "phase 4d physical count",
					notes: "count shortage",
				}),
			expected: {
				note: "phase 4d physical count | count shortage",
				referenceType: "inventory_adjustment",
				unitCost: 20,
				totalCost: 60,
			},
		});
		assert.equal(
			countMovement.log.referenceId,
			countMovement.result.id,
			"inventory count adjustment: referenceId should link row.",
		);
		await assertRecentAudit({
			action: "INVENTORY_ADJUSTMENT_CREATED",
			module: "Inventory",
			search: countItem.name,
			entityId: countMovement.result.id,
		});

		const damagedItem = await createItem(token, {
			name: `Damaged Movement ${token}`,
			sku: `DMG-MOVE-${token}`,
			category: category.name,
			quantity: 9,
			costPrice: 30,
		});
		const damagedMovement = await assertSingleMovement({
			label: "damaged stock",
			itemId: damagedItem.id,
			reason: "DAMAGED_STOCK",
			delta: -2,
			action: () =>
				createDamagedStock({
					inventoryItemId: damagedItem.id,
					quantity: 2,
					reason: "phase 4d damage",
					notes: "shelf breakage",
				}),
			expected: {
				note: "phase 4d damage | shelf breakage",
				referenceType: "damaged_stock",
				unitCost: 30,
				totalCost: 60,
			},
		});
		assert.equal(
			damagedMovement.log.referenceId,
			damagedMovement.result.id,
			"damaged stock: referenceId should link row.",
		);
		await assertRecentAudit({
			action: "DAMAGED_STOCK_CREATED",
			module: "Inventory",
			search: damagedItem.name,
			entityId: damagedMovement.result.id,
		});

		const poItem = await createItem(token, {
			name: `PO Movement ${token}`,
			sku: `PO-MOVE-${token}`,
			category: category.name,
			quantity: 10,
			costPrice: 10,
			sellPrice: 22,
			supplierId: supplier.id,
		});
		const purchaseOrder = await createPurchaseOrder({
			supplierId: supplier.id,
			notes: "phase 4d PO",
			items: [{ inventoryItemId: poItem.id, quantity: 5, unitCost: 18, sellPrice: 40 }],
		});
		const poMovement = await assertSingleMovement({
			label: "purchase receiving",
			itemId: poItem.id,
			reason: "RECEIVED_SHIPMENT",
			delta: 5,
			action: () => receivePurchaseOrder(purchaseOrder.id),
			expected: {
				noteIncludes: "PO received",
				unitCost: 18,
				totalCost: 90,
			},
		});
		assert.equal(poMovement.result.status, "RECEIVED", "purchase receiving: PO should be received.");
		await assertRecentAudit({
			action: "STOCK_RECEIVED",
			module: "Inventory",
			search: poItem.name,
			entityId: poItem.id,
		});
		await assertRecentAudit({
			action: "PO_RECEIVED",
			module: "Suppliers",
			search: poMovement.result.poNumber,
			entityId: poMovement.result.id,
		});

		const saleItem = await createItem(token, {
			name: `Sale Movement ${token}`,
			sku: `SALE-MOVE-${token}`,
			category: category.name,
			quantity: 6,
			costPrice: 7,
			sellPrice: 21,
		});
		const saleMovement = await assertSingleMovement({
			label: "sale stock deduction",
			itemId: saleItem.id,
			reason: "SALE",
			delta: -2,
			action: () =>
				createSale({
					items: [{ inventoryItemId: saleItem.id, quantity: 2 }],
					paymentMethod: "CASH",
					cashierName: actor.displayName,
					taxEnabled: false,
				}),
			expected: {
				noteIncludes: "Sold in",
			},
		});
		assert.equal(
			saleMovement.log.relatedSaleId,
			saleMovement.result.id,
			"sale stock deduction: relatedSaleId should link sale.",
		);
		await assertRecentAudit({
			action: "SALE_COMPLETED",
			module: "POS",
			search: saleMovement.result.saleNumber,
			entityId: saleMovement.result.id,
		});

		const saleDetail = await getSaleById(saleMovement.result.id);
		const returnMovement = await assertSingleMovement({
			label: "sale return stock restoration",
			itemId: saleItem.id,
			reason: "RETURN",
			delta: 1,
			action: () =>
				createReturn({
					saleId: saleMovement.result.id,
					items: [{ saleItemId: saleDetail.items[0].id, quantity: 1, condition: "RESALABLE" }],
					reason: "phase 4d return",
					paymentMethod: "CASH",
					pin: defaultAdminPin,
				}),
			expected: {
				noteIncludes: "Returned from sale",
				relatedSaleId: saleMovement.result.id,
			},
		});
		assert.ok(returnMovement.result.id, "sale return stock restoration: return document should be created.");
		await assertRecentAudit({
			action: "REFUND_ISSUED",
			module: "POS",
			search: `${saleMovement.result.id}`,
			entityId: saleMovement.result.id,
		});

		const customer = await createCustomer({
			name: `Movement Customer ${token}`,
			phone: `5500${token}`,
			address: "Movement address",
		});
		const repairItem = await createItem(token, {
			name: `Repair Movement ${token}`,
			sku: `REP-MOVE-${token}`,
			category: category.name,
			quantity: 5,
			costPrice: 6,
			sellPrice: 18,
			type: "BOTH",
		});
		const repair = await createRepair({
			customerId: customer.id,
			deviceBrand: "Apple",
			deviceModel: "iPhone",
			deviceColor: "Black",
			issueDescription: "No display",
			estimatedCost: 120,
		});
		const repairConsumeMovement = await assertSingleMovement({
			label: "repair part consumption",
			itemId: repairItem.id,
			reason: "USED_IN_REPAIR",
			delta: -2,
			action: () => addRepairPart(repair.id, repairItem.id, 2),
			expected: {
				noteIncludes: "Consumed in repair",
				relatedRepairJobId: repair.id,
			},
		});
		assert.ok(
			(await getRepairById(repair.id)).parts.some((part) => part.id === repairConsumeMovement.result.id),
			"repair part consumption: repair should contain part row.",
		);
		await assertRecentAudit({
			action: "JOB_PART_ADDED",
			module: "Repairs",
			search: repair.ticketNumber,
			entityId: repair.id,
		});

		await assertSingleMovement({
			label: "repair part removal/restoration",
			itemId: repairItem.id,
			reason: "RETURN",
			delta: 2,
			action: () => deleteRepairPart(repairConsumeMovement.result.id),
			expected: {
				noteIncludes: "Returned from repair",
				relatedRepairJobId: repair.id,
			},
		});
		assert.ok(
			!(await getRepairById(repair.id)).parts.some((part) => part.id === repairConsumeMovement.result.id),
			"repair part removal/restoration: repair part row should be removed.",
		);
		await assertRecentAudit({
			action: "JOB_PART_REMOVED",
			module: "Repairs",
			search: repair.ticketNumber,
			entityId: repair.id,
		});

		const failSaleFirst = await createItem(token, {
			name: `Fail Sale First ${token}`,
			sku: `FAIL-SALE-FIRST-${token}`,
			category: category.name,
			quantity: 4,
		});
		const failSaleSecond = await createItem(token, {
			name: `Fail Sale Second ${token}`,
			sku: `FAIL-SALE-SECOND-${token}`,
			category: category.name,
			quantity: 1,
		});
		await assertNoRollbackLeak({
			label: "failed multi-item sale rollback",
			itemId: failSaleFirst.id,
			reason: "SALE",
			expectedError: /Insufficient stock/i,
			action: () =>
				createSale({
					items: [
						{ inventoryItemId: failSaleFirst.id, quantity: 2 },
						{ inventoryItemId: failSaleSecond.id, quantity: 2 },
					],
					taxEnabled: false,
				}),
		});

		const failPoFirst = await createItem(token, {
			name: `Fail PO First ${token}`,
			sku: `FAIL-PO-FIRST-${token}`,
			category: category.name,
			quantity: 3,
			supplierId: supplier.id,
		});
		const failPoSecond = await createItem(token, {
			name: `Fail PO Second ${token}`,
			sku: `FAIL-PO-SECOND-${token}`,
			category: category.name,
			quantity: 2,
			supplierId: supplier.id,
		});
		const failingPo = await createPurchaseOrder({
			supplierId: supplier.id,
			items: [
				{ inventoryItemId: failPoFirst.id, quantity: 2, unitCost: 21 },
				{ inventoryItemId: failPoSecond.id, quantity: 2, unitCost: 23 },
			],
		});
		await deleteInventoryItem(failPoSecond.id);
		await assertNoRollbackLeak({
			label: "failed purchase receiving rollback",
			itemId: failPoFirst.id,
			reason: "RECEIVED_SHIPMENT",
			expectedError: /not found/i,
			action: () => receivePurchaseOrder(failingPo.id),
		});
		const failedPoAfter = rowsOf(await getPurchaseOrders({ page: 1, pageSize: 100 })).find(
			(row) => row.id === failingPo.id,
		);
		assert.equal(failedPoAfter.status, "PENDING", "failed purchase receiving rollback: PO should remain pending.");

		console.log("Stock movement invariant regression suite passed.");
		console.log(
			JSON.stringify(
				{
					database: testDbPath,
					covered: [
						"inventory CRUD initial stock",
						"CSV import initial stock",
						"manual stock increase",
						"manual stock decrease",
						"inventory count adjustment",
						"damaged stock",
						"purchase receiving",
						"sale stock deduction",
						"sale return stock restoration",
						"repair part consumption",
						"repair part removal/restoration",
						"failed sale rollback",
						"failed purchase receiving rollback",
						"stock log actor attribution",
						"stock log source fields",
						"audit attribution",
					],
				},
				null,
				2,
			),
		);
	});
};

run()
	.catch((error) => {
		console.error("Stock movement invariant regression suite failed:", error);
		process.exitCode = 1;
	})
	.finally(async () => {
		diagnostics.log("cleanup:start", { lastPhase: diagnostics.getLastPhase(), exitCode: process.exitCode || 0 });
		if (closeDatabase) {
			await closeDatabase().catch(() => {});
			diagnostics.log("cleanup:database-closed");
		}
		await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
		diagnostics.log("cleanup:temp-removed");
		diagnostics.log("electron:exit", { exitCode: process.exitCode || 0 });
		app.exit(process.exitCode || 0);
	});
