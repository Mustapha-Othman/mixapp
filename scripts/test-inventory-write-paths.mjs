import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import Database from "better-sqlite3";
import { app } from "electron";
import { createTestDiagnostics } from "./test-infra-diagnostics.mjs";

let tempDir = "";
let testDbPath = "";
const diagnostics = createTestDiagnostics("inventory-write-paths");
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
let ensureInventoryItemBarcode;
let getAuditLogs;
let getAuthUsers;
let getDamagedStock;
let getInventory;
let getInventoryAdjustments;
let getInventoryByCode;
let getInventoryById;
let getPosInventoryProducts;
let getPurchaseOrders;
let getRepairById;
let getSaleById;
let getStockAdjustments;
let initializeDatabase;
let receivePurchaseOrder;
let runWithAuditContext;
let updateInventoryItem;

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
		ensureInventoryItemBarcode,
		getAuditLogs,
		getAuthUsers,
		getDamagedStock,
		getInventory,
		getInventoryAdjustments,
		getInventoryByCode,
		getInventoryById,
		getPosInventoryProducts,
		getPurchaseOrders,
		getRepairById,
		getSaleById,
		getStockAdjustments,
		initializeDatabase,
		receivePurchaseOrder,
		runWithAuditContext,
		updateInventoryItem,
	} = await import("../src/database.js"));
	diagnostics.log("database:import:done");
};

let actor = {
	id: 4242,
	username: "inventory-regression-user",
	displayName: "Inventory Regression User",
	role: "ADMIN",
};
const defaultAdminPin = process.env.UNOLITESYSTEM_DEFAULT_ADMIN_PIN || "1234";

const roundMoney = (value) => Math.round(Number(value || 0) * 100) / 100;
const rowsOf = (result) => (Array.isArray(result?.rows) ? result.rows : []);
const namesOf = (rows) => rows.map((row) => row.name);
const toArabicIndicDigits = (value) =>
	`${value}`.replace(/\d/g, (digit) => String.fromCharCode(0x0660 + Number(digit)));
const internalBarcodeForId = (id) => `2${Number(id).toString().padStart(7, "0")}`;

const assertRecentTimestamp = (value, message) => {
	assert.ok(value, message);
	const parsed = new Date(`${value}`.replace(" ", "T"));
	assert.ok(!Number.isNaN(parsed.getTime()), `${message}: ${value}`);
};

const stockLogsFor = async (inventoryItemId, filters = {}) =>
	rowsOf(await getStockAdjustments({ inventoryItemId, page: 1, pageSize: 100, ...filters }));

const latestStockLog = async (inventoryItemId, reason = null) => {
	const rows = await stockLogsFor(inventoryItemId, reason ? { reason } : {});
	assert.ok(rows.length > 0, `Expected a stock adjustment log${reason ? ` for ${reason}` : ""}.`);
	return [...rows].sort((left, right) => Number(right.id || 0) - Number(left.id || 0))[0];
};

const auditRows = async (filters = {}) => rowsOf(await getAuditLogs({ page: 1, pageSize: 100, ...filters }));

const assertAudit = async ({ action, module, search, entityId, userName = actor.displayName }) => {
	const rows = await auditRows({ action, module, search });
	const row = rows.find((entry) => (entityId == null ? true : entry.entityId === entityId));
	assert.ok(row, `Expected audit action ${action}${search ? ` matching ${search}` : ""}.`);
	assert.equal(row.userName, userName, `${action} should preserve audit user attribution.`);
	assertRecentTimestamp(row.timestamp, `${action} should include a parseable timestamp`);
	return row;
};

const withActor = (callback) =>
	runWithAuditContext(
		{
			user: actor,
			sessionId: "inventory-regression-session",
			ipAddress: "127.0.0.1",
		},
		callback,
	);

const createItem = async (token, overrides = {}) => {
	const name = overrides.name || `Write Path Item ${token} ${Math.floor(Math.random() * 100000)}`;
	const sku = overrides.sku;
	return createInventoryItem({
		name,
		sku,
		barcode: "barcode" in overrides ? overrides.barcode : `BAR-${token}-${Math.floor(Math.random() * 100000)}`,
		category: overrides.category,
		categories: overrides.categories,
		type: overrides.type || "BOTH",
		brand: overrides.brand || "Regression",
		model: overrides.model || "R1",
		costPrice: overrides.costPrice ?? 10,
		sellPrice: overrides.sellPrice ?? 25,
		quantity: overrides.quantity ?? 5,
		minQuantity: overrides.minQuantity ?? 1,
		supplierId: overrides.supplierId,
	});
};

const assertInventorySearchFinds = async (id, search, message) => {
	const result = await getInventory({ search, page: 1, pageSize: 20 });
	assert.ok(rowsOf(result).some((row) => row.id === id), message);
};

const assertInventorySearchExcludes = async (id, search, message) => {
	const result = await getInventory({ search, page: 1, pageSize: 20 });
	assert.ok(!rowsOf(result).some((row) => row.id === id), message);
};

const run = async () => {
	diagnostics.log("temp-db:create:start");
	tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "uno-inventory-write-paths-"));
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
	diagnostics.log("database:legacy-duplicate-barcode-repair:start");
	await closeDatabase();
	const legacyDatabase = new Database(testDbPath);
	legacyDatabase.exec(`
		DROP TRIGGER IF EXISTS "InventoryItem_barcode_unique_insert";
		DROP TRIGGER IF EXISTS "InventoryItem_barcode_unique_update";
		DROP INDEX IF EXISTS "InventoryItem_barcode_nocase_key";
		DROP INDEX IF EXISTS "InventoryItem_barcode_key";
		INSERT INTO "InventoryItem"
			("name", "sku", "barcode", "category", "type", "costPrice", "sellPrice", "quantity", "minQuantity", "createdAt", "updatedAt")
		VALUES
			('Legacy Barcode Original', 'LEGACY-BAR-ORIGINAL', ' LEGACY-DUP-BAR ', 'Other', 'BOTH', 1, 2, 1, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
			('Legacy Barcode Duplicate', 'LEGACY-BAR-DUPLICATE', 'legacy-dup-bar', 'Other', 'BOTH', 1, 2, 1, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
			('Legacy Arabic Barcode', 'LEGACY-ARABIC-BAR', 'LEGACY-١٢٣٤٥', 'Other', 'BOTH', 1, 2, 1, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
	`);
	legacyDatabase.close();
	await initializeDatabase();
	const repairedLegacyBarcodeItems = rowsOf(
		await getInventory({ search: "Legacy Barcode", page: 1, pageSize: 20 }),
	);
	const repairedLegacyOriginal = repairedLegacyBarcodeItems.find((item) => item.sku === "LEGACY-BAR-ORIGINAL");
	const repairedLegacyDuplicate = repairedLegacyBarcodeItems.find((item) => item.sku === "LEGACY-BAR-DUPLICATE");
	assert.equal(repairedLegacyOriginal?.barcode, "LEGACY-DUP-BAR");
	assert.equal(repairedLegacyDuplicate?.barcode, null);
	assert.equal((await getInventoryByCode("LEGACY-12345"))?.sku, "LEGACY-ARABIC-BAR");
	assert.ok(
		rowsOf(await getPosInventoryProducts({ search: "LEGACY-12345", page: 1, pageSize: 20 })).some(
			(item) => item.sku === "LEGACY-ARABIC-BAR",
		),
		"Legacy Arabic-digit barcodes should remain searchable after an online update.",
	);
	diagnostics.log("database:legacy-duplicate-barcode-repair:done");
	diagnostics.log("test-actor:resolve:start");
	const adminUser = (await getAuthUsers()).find((user) => user.username === "admin");
	assert.ok(adminUser?.id, "Default admin user should exist for audit attribution and PIN-protected returns.");
	actor = {
		id: adminUser.id,
		username: adminUser.username,
		displayName: adminUser.displayName || adminUser.username,
		role: adminUser.role,
	};
	diagnostics.log("test-actor:resolve:done", { actorId: actor.id, username: actor.username });

	diagnostics.log("inventory:assertions:start");
	await withActor(async () => {
		const token = `${Date.now().toString(36)}${Math.floor(Math.random() * 100000)}`;
		const categoryA = await createInventoryCategory({ name: `Write Category A ${token}` });
		const categoryB = await createInventoryCategory({ name: `Write Category B ${token}` });
		const categoryC = await createInventoryCategory({ name: `Write Category C ${token}` });
		const supplierA = await createSupplier({
			name: `Write Supplier A ${token}`,
			contactPerson: "Supplier A Contact",
			phone: `5100${token}`,
		});
		const supplierB = await createSupplier({
			name: `Write Supplier B ${token}`,
			contactPerson: "Supplier B Contact",
			phone: `5200${token}`,
		});

		const generatedSkuItem = await createItem(token, {
			name: `Auto SKU Screen ${token}`,
			sku: "",
			barcode: `AUTO-BAR-${token}`,
			category: categoryA.name,
			categories: [categoryA.name, categoryB.name],
			type: "FOR_SALE",
			costPrice: 12,
			sellPrice: 32,
			quantity: 4,
			minQuantity: 2,
			supplierId: supplierA.id,
		});
		assert.ok(generatedSkuItem.sku.startsWith("AUTO-SKU-SCREEN"), "SKU generation should derive from item name.");
		assert.equal(generatedSkuItem.barcode, `AUTO-BAR-${token}`);
		assert.equal(generatedSkuItem.category, categoryA.name);
		assert.deepEqual(generatedSkuItem.categories, [categoryA.name, categoryB.name]);
		assert.equal(generatedSkuItem.supplierId, supplierA.id);
		assert.equal(generatedSkuItem.supplier?.id, supplierA.id);
		assert.equal((await getInventoryByCode(generatedSkuItem.sku)).id, generatedSkuItem.id);
		assert.equal((await getInventoryByCode(generatedSkuItem.barcode)).id, generatedSkuItem.id);
		const automaticBarcodeItem = await createItem(`${token}-automatic-barcode`, {
			barcode: null,
			category: categoryA.name,
		});
		assert.match(automaticBarcodeItem.barcode, /^2\d{7}$/, "Missing barcode should receive an 8-digit internal barcode.");
		assert.equal((await getInventoryByCode(automaticBarcodeItem.barcode)).id, automaticBarcodeItem.id);
		assert.equal(
			(await getInventoryById(automaticBarcodeItem.id)).barcode,
			automaticBarcodeItem.barcode,
			"Generated internal barcode should be persisted on the inventory item.",
		);
		const regeneratedBarcodeItem = await updateInventoryItem(automaticBarcodeItem.id, { barcode: null });
		assert.equal(regeneratedBarcodeItem.barcode, automaticBarcodeItem.barcode, "Clearing an auto barcode should retain its stable code.");
		const reservedCandidate = internalBarcodeForId(automaticBarcodeItem.id + 2);
		const candidateOwner = await createItem(`${token}-reserved-internal-barcode`, {
			barcode: reservedCandidate,
			category: categoryA.name,
		});
		const collisionSafeItem = await createItem(`${token}-collision-safe-barcode`, {
			barcode: null,
			category: categoryA.name,
		});
		assert.equal(collisionSafeItem.id, candidateOwner.id + 1);
		assert.notEqual(collisionSafeItem.barcode, reservedCandidate, "Generated barcode should skip an existing candidate.");
		assert.match(collisionSafeItem.barcode, /^2\d{7}$/);
		assert.equal((await getInventoryByCode(reservedCandidate)).id, candidateOwner.id);
		assert.equal((await getInventoryByCode(collisionSafeItem.barcode)).id, collisionSafeItem.id);
		const legacyBarcodeItem = await createItem(`${token}-legacy-barcode`, {
			barcode: `LEGACY-PRINT-${token}`,
			category: categoryA.name,
		});
		await updateInventoryItem(legacyBarcodeItem.id, { barcode: null });
		const ensuredBarcodeItem = await ensureInventoryItemBarcode(legacyBarcodeItem.id);
		assert.match(ensuredBarcodeItem.barcode, /^2\d{7}$/, "Printing an old item without a barcode should persist an internal barcode.");
		assert.equal((await ensureInventoryItemBarcode(legacyBarcodeItem.id)).barcode, ensuredBarcodeItem.barcode);
		const localizedBarcode = `AR-${toArabicIndicDigits(token)}`;
		const normalizedBarcodeItem = await createItem(`${token}-localized-barcode`, {
			barcode: localizedBarcode,
			category: categoryA.name,
		});
		assert.equal(normalizedBarcodeItem.barcode, `AR-${token}`);
		assert.equal((await getInventoryByCode(localizedBarcode)).id, normalizedBarcodeItem.id);
		await assertInventorySearchFinds(generatedSkuItem.id, generatedSkuItem.sku, "Created item should be searchable by SKU.");
		assert.equal((await latestStockLog(generatedSkuItem.id, "RECEIVED_SHIPMENT")).delta, 4);
		await assertAudit({ action: "PRODUCT_CREATED", module: "Inventory", search: generatedSkuItem.name, entityId: generatedSkuItem.id });
		await assertAudit({ action: "STOCK_RECEIVED", module: "Inventory", search: generatedSkuItem.name, entityId: generatedSkuItem.id });

		await assert.rejects(
			() =>
				createInventoryItem({
					name: `Duplicate SKU Probe ${token}`,
					sku: generatedSkuItem.sku,
					category: categoryA.name,
				}),
			/already exists/i,
			"Duplicate SKU validation should remain intact.",
		);
		await assert.rejects(
			() =>
				createItem(token, {
					name: `Duplicate Barcode Probe ${token}`,
					sku: `DUP-BAR-${token}`,
					barcode: generatedSkuItem.barcode.toLowerCase(),
					category: categoryA.name,
				}),
			/barcode .* already exists/i,
			"Duplicate barcode validation should reject case-insensitive matches.",
		);
		await assert.rejects(
			() => createInventoryItem({ name: "", sku: "", category: categoryA.name }),
			/name and SKU are required/i,
			"Required-name validation should remain intact.",
		);
		await assert.rejects(
			() => createItem(token, { name: `Missing Supplier ${token}`, category: categoryA.name, supplierId: 99999999 }),
			/Supplier not found/i,
			"Supplier validation should remain intact.",
		);

		const updatedItem = await updateInventoryItem(generatedSkuItem.id, {
			name: `Updated Auto SKU Screen ${token}`,
			barcode: `UPDATED-BAR-${token}`,
			category: categoryC.name,
			categories: [categoryC.name, categoryB.name],
			type: "INTERNAL_USE",
			brand: "UpdatedBrand",
			model: "UpdatedModel",
			supplierId: supplierB.id,
		});
		assert.equal(updatedItem.name, `Updated Auto SKU Screen ${token}`);
		assert.equal(updatedItem.barcode, `UPDATED-BAR-${token}`);
		assert.equal(updatedItem.category, categoryC.name);
		assert.deepEqual(updatedItem.categories, [categoryC.name, categoryB.name]);
		assert.equal(updatedItem.type, "INTERNAL_USE");
		assert.equal(updatedItem.supplierId, supplierB.id);
		await assertInventorySearchFinds(updatedItem.id, "UpdatedBrand", "Updated item should be searchable by brand.");
		assert.equal((await getInventoryByCode(`UPDATED-BAR-${token}`)).id, updatedItem.id);
		await assertAudit({ action: "PRODUCT_UPDATED", module: "Inventory", search: updatedItem.name, entityId: updatedItem.id });

		const barcodeCollisionItem = await createItem(token, {
			name: `Barcode Collision ${token}`,
			sku: `BAR-COLLISION-${token}`,
			barcode: `COLLISION-${token}`,
			category: categoryA.name,
		});
		await assert.rejects(
			() => updateInventoryItem(barcodeCollisionItem.id, { barcode: updatedItem.barcode.toLowerCase() }),
			/barcode .* already exists/i,
			"Updating an item should not allow another item's barcode.",
		);

		const disabledItem = await createItem(token, {
			name: `Disabled Inventory ${token}`,
			sku: `DIS-${token}`,
			category: categoryA.name,
			type: "FOR_SALE",
			quantity: 1,
		});
		await deleteInventoryItem(disabledItem.id);
		await assert.rejects(() => getInventoryById(disabledItem.id), /not found/i, "Soft-deleted items should not load by id.");
		await assertInventorySearchExcludes(disabledItem.id, disabledItem.sku, "Soft-deleted items should be hidden from inventory search.");
		assert.ok(
			!rowsOf(await getPosInventoryProducts({ search: disabledItem.sku, page: 1, pageSize: 10 })).some(
				(row) => row.id === disabledItem.id,
			),
			"Soft-deleted items should be hidden from POS inventory.",
		);
		await assertAudit({ action: "PRODUCT_DELETED", module: "Inventory", search: disabledItem.name, entityId: disabledItem.id });

		const stockItem = await createItem(token, {
			name: `Manual Stock ${token}`,
			sku: `STK-${token}`,
			category: categoryA.name,
			costPrice: 15,
			sellPrice: 35,
			quantity: 10,
			minQuantity: 3,
		});
		await adjustInventoryStock(stockItem.id, 5, "MANUAL_CORRECTION", "cycle count increase");
		assert.equal((await getInventoryById(stockItem.id)).quantity, 15);
		let log = await latestStockLog(stockItem.id, "MANUAL_CORRECTION");
		assert.equal(log.delta, 5);
		assert.equal(log.note, "cycle count increase");
		assert.equal(log.quantityBefore, 10);
		assert.equal(log.quantityAfter, 15);
		assert.equal(log.userName, actor.displayName);
		await assertAudit({ action: "STOCK_ADJUSTED", module: "Inventory", search: stockItem.name, entityId: stockItem.id });
		await adjustInventoryStock(stockItem.id, -4, "MANUAL_CORRECTION", "cycle count decrease");
		assert.equal((await getInventoryById(stockItem.id)).quantity, 11);
		log = await latestStockLog(stockItem.id, "MANUAL_CORRECTION");
		assert.equal(log.delta, -4);
		assert.equal(log.quantityBefore, 15);
		assert.equal(log.quantityAfter, 11);

		const adjustmentItem = await createItem(token, {
			name: `Inventory Count ${token}`,
			sku: `ADJ-${token}`,
			category: categoryA.name,
			costPrice: 20,
			quantity: 8,
		});
		const inventoryAdjustment = await createInventoryAdjustment({
			inventoryItemId: adjustmentItem.id,
			actualQuantity: 5,
			reason: "physical count",
			notes: "shortage check",
		});
		assert.equal(inventoryAdjustment.differenceQuantity, -3);
		assert.equal(inventoryAdjustment.unitCost, 20);
		assert.equal(inventoryAdjustment.totalCostImpact, 60);
		assert.equal(inventoryAdjustment.userName, actor.displayName);
		assert.equal((await getInventoryById(adjustmentItem.id)).quantity, 5);
		assert.ok(
			rowsOf(await getInventoryAdjustments({ inventoryItemId: adjustmentItem.id, page: 1, pageSize: 10 })).some(
				(row) => row.id === inventoryAdjustment.id,
			),
			"Inventory adjustment row should be queryable through the facade.",
		);
		log = await latestStockLog(adjustmentItem.id, "INVENTORY_ADJUSTMENT_OUT");
		assert.equal(log.delta, -3);
		assert.equal(log.referenceType, "inventory_adjustment");
		assert.equal(log.referenceId, inventoryAdjustment.id);
		await assertAudit({
			action: "INVENTORY_ADJUSTMENT_CREATED",
			module: "Inventory",
			search: adjustmentItem.name,
			entityId: inventoryAdjustment.id,
		});

		const damagedItem = await createItem(token, {
			name: `Damaged Stock ${token}`,
			sku: `DMG-${token}`,
			category: categoryA.name,
			costPrice: 30,
			quantity: 9,
		});
		const damaged = await createDamagedStock({
			inventoryItemId: damagedItem.id,
			quantity: 2,
			reason: "cracked packaging",
			notes: "warehouse inspection",
		});
		assert.equal(damaged.quantity, 2);
		assert.equal(damaged.unitCost, 30);
		assert.equal(damaged.totalLoss, 60);
		assert.equal(damaged.userName, actor.displayName);
		assert.equal((await getInventoryById(damagedItem.id)).quantity, 7);
		assert.ok(
			rowsOf(await getDamagedStock({ inventoryItemId: damagedItem.id, page: 1, pageSize: 10 })).some(
				(row) => row.id === damaged.id,
			),
			"Damaged stock row should be queryable through the facade.",
		);
		log = await latestStockLog(damagedItem.id, "DAMAGED_STOCK");
		assert.equal(log.delta, -2);
		assert.equal(log.quantityBefore, 9);
		assert.equal(log.quantityAfter, 7);
		assert.equal(log.referenceType, "damaged_stock");
		assert.equal(log.referenceId, damaged.id);
		await assertAudit({ action: "DAMAGED_STOCK_CREATED", module: "Inventory", search: damagedItem.name, entityId: damaged.id });

		const poItem = await createItem(token, {
			name: `PO Weighted Cost ${token}`,
			sku: `PO-${token}`,
			category: categoryA.name,
			costPrice: 10,
			sellPrice: 22,
			quantity: 10,
			supplierId: supplierA.id,
		});
		const purchaseOrder = await createPurchaseOrder({
			supplierId: supplierA.id,
			notes: "write-path regression PO",
			items: [
				{
					inventoryItemId: poItem.id,
					quantity: 10,
					unitCost: 20,
					sellPrice: 45,
					priceChangeReason: "supplier price update",
					priceChangeType: "BOTH",
				},
			],
		});
		assert.equal(purchaseOrder.status, "PENDING");
		const receivedPo = await receivePurchaseOrder(purchaseOrder.id);
		assert.equal(receivedPo.status, "RECEIVED");
		assert.ok(receivedPo.receivedAt, "Received PO should persist receivedAt.");
		const receivedPoItem = await getInventoryById(poItem.id);
		assert.equal(receivedPoItem.quantity, 20);
		assert.equal(roundMoney(receivedPoItem.costPrice), 15);
		assert.equal(roundMoney(receivedPoItem.sellPrice), 45);
		log = await latestStockLog(poItem.id, "RECEIVED_SHIPMENT");
		assert.equal(log.delta, 10);
		assert.equal(roundMoney(log.unitCost), 20);
		assert.equal(roundMoney(log.totalCost), 200);
		await assertAudit({ action: "STOCK_RECEIVED", module: "Inventory", search: poItem.name, entityId: poItem.id });
		await assertAudit({ action: "PRICE_CHANGED", module: "Inventory", search: poItem.name, entityId: poItem.id });
		await assertAudit({ action: "PO_RECEIVED", module: "Suppliers", search: receivedPo.poNumber, entityId: receivedPo.id });

		const saleItemA = await createItem(token, {
			name: `Sale A ${token}`,
			sku: `SALE-A-${token}`,
			category: categoryA.name,
			costPrice: 7,
			sellPrice: 21,
			quantity: 6,
		});
		const saleItemB = await createItem(token, {
			name: `Sale B ${token}`,
			sku: `SALE-B-${token}`,
			category: categoryA.name,
			costPrice: 9,
			sellPrice: 27,
			quantity: 5,
		});
		const sale = await createSale({
			items: [
				{ inventoryItemId: saleItemA.id, quantity: 2 },
				{ inventoryItemId: saleItemB.id, quantity: 3, unitPrice: 30 },
			],
			paymentMethod: "CASH",
			cashierName: actor.displayName,
			taxEnabled: false,
		});
		assert.equal((await getInventoryById(saleItemA.id)).quantity, 4);
		assert.equal((await getInventoryById(saleItemB.id)).quantity, 2);
		assert.equal(roundMoney(sale.totalAmount), 132);
		assert.equal(roundMoney(sale.finalAmount), 132);
		assert.equal((await latestStockLog(saleItemA.id, "SALE")).relatedSaleId, sale.id);
		assert.equal((await latestStockLog(saleItemB.id, "SALE")).relatedSaleId, sale.id);
		await assertAudit({ action: "SALE_COMPLETED", module: "POS", search: sale.saleNumber, entityId: sale.id });

		const saleDetail = await getSaleById(sale.id);
		const returnDoc = await createReturn({
			saleId: sale.id,
			items: [{ saleItemId: saleDetail.items[0].id, quantity: 1, condition: "RESALABLE" }],
			reason: "customer return",
			paymentMethod: "CASH",
			pin: defaultAdminPin,
		});
		assert.equal((await getInventoryById(saleItemA.id)).quantity, 5);
		assert.ok(returnDoc.id, "Return should be created.");
		log = await latestStockLog(saleItemA.id, "RETURN");
		assert.equal(log.delta, 1);
		assert.equal(log.relatedSaleId, sale.id);
		await assertAudit({ action: "REFUND_ISSUED", module: "POS", search: `${sale.id}`, entityId: sale.id });

		const customer = await createCustomer({
			name: `Repair Customer ${token}`,
			phone: `5300${token}`,
			address: "Regression address",
		});
		const repairPartItem = await createItem(token, {
			name: `Repair Part ${token}`,
			sku: `REP-${token}`,
			category: categoryA.name,
			costPrice: 6,
			sellPrice: 18,
			quantity: 5,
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
		const repairPart = await addRepairPart(repair.id, repairPartItem.id, 2);
		assert.equal((await getInventoryById(repairPartItem.id)).quantity, 3);
		assert.equal(repairPart.inventoryItemId, repairPartItem.id);
		log = await latestStockLog(repairPartItem.id, "USED_IN_REPAIR");
		assert.equal(log.delta, -2);
		assert.equal(log.relatedRepairJobId, repair.id);
		assert.ok((await getRepairById(repair.id)).parts.some((part) => part.id === repairPart.id));
		await deleteRepairPart(repairPart.id);
		assert.equal((await getInventoryById(repairPartItem.id)).quantity, 5);
		log = await latestStockLog(repairPartItem.id, "RETURN");
		assert.equal(log.delta, 2);
		assert.equal(log.relatedRepairJobId, repair.id);
		assert.ok(!(await getRepairById(repair.id)).parts.some((part) => part.id === repairPart.id));
		await assertAudit({ action: "JOB_PART_ADDED", module: "Repairs", search: repair.ticketNumber, entityId: repair.id });
		await assertAudit({ action: "JOB_PART_REMOVED", module: "Repairs", search: repair.ticketNumber, entityId: repair.id });

		const failingSaleItemA = await createItem(token, {
			name: `Fail Sale A ${token}`,
			sku: `FAIL-SALE-A-${token}`,
			category: categoryA.name,
			quantity: 4,
		});
		const failingSaleItemB = await createItem(token, {
			name: `Fail Sale B ${token}`,
			sku: `FAIL-SALE-B-${token}`,
			category: categoryA.name,
			quantity: 1,
		});
		const beforeFailSaleLogs = (await stockLogsFor(failingSaleItemA.id, { reason: "SALE" })).length;
		await assert.rejects(
			() =>
				createSale({
					items: [
						{ inventoryItemId: failingSaleItemA.id, quantity: 2 },
						{ inventoryItemId: failingSaleItemB.id, quantity: 2 },
					],
					taxEnabled: false,
				}),
			/Insufficient stock/i,
			"Multi-item sale should reject when any line exceeds stock.",
		);
		assert.equal((await getInventoryById(failingSaleItemA.id)).quantity, 4);
		assert.equal((await stockLogsFor(failingSaleItemA.id, { reason: "SALE" })).length, beforeFailSaleLogs);

		const beforeInvalidAdjustment = await getInventoryById(stockItem.id);
		const beforeInvalidAdjustmentLogs = (await stockLogsFor(stockItem.id, { reason: "MANUAL_CORRECTION" })).length;
		await assert.rejects(
			() => adjustInventoryStock(stockItem.id, -999, "MANUAL_CORRECTION", "should rollback"),
			/negative/i,
			"Negative stock adjustment should reject.",
		);
		assert.equal((await getInventoryById(stockItem.id)).quantity, beforeInvalidAdjustment.quantity);
		assert.equal((await stockLogsFor(stockItem.id, { reason: "MANUAL_CORRECTION" })).length, beforeInvalidAdjustmentLogs);

		const poFailFirst = await createItem(token, {
			name: `PO Fail First ${token}`,
			sku: `PO-FAIL-A-${token}`,
			category: categoryA.name,
			quantity: 3,
			costPrice: 11,
		});
		const poFailSecond = await createItem(token, {
			name: `PO Fail Deleted ${token}`,
			sku: `PO-FAIL-B-${token}`,
			category: categoryA.name,
			quantity: 2,
			costPrice: 13,
		});
		const failingPo = await createPurchaseOrder({
			supplierId: supplierA.id,
			items: [
				{ inventoryItemId: poFailFirst.id, quantity: 2, unitCost: 21 },
				{ inventoryItemId: poFailSecond.id, quantity: 2, unitCost: 23 },
			],
		});
		await deleteInventoryItem(poFailSecond.id);
		const beforePoFailLogs = (await stockLogsFor(poFailFirst.id, { reason: "RECEIVED_SHIPMENT" })).length;
		await assert.rejects(
			() => receivePurchaseOrder(failingPo.id),
			/not found/i,
			"PO receive should rollback when a later item is unavailable.",
		);
		assert.equal((await getInventoryById(poFailFirst.id)).quantity, 3);
		assert.equal((await stockLogsFor(poFailFirst.id, { reason: "RECEIVED_SHIPMENT" })).length, beforePoFailLogs);
		const failedPoAfter = rowsOf(await getPurchaseOrders({ page: 1, pageSize: 100 })).find((row) => row.id === failingPo.id);
		assert.equal(failedPoAfter.status, "PENDING");

		console.log("Inventory write-path regression suite passed.");
		console.log(
			JSON.stringify(
				{
					database: testDbPath,
					covered: [
						"inventory item creation and validation",
						"inventory item update and searchability",
						"inventory soft delete visibility",
						"manual stock adjustments and logs",
						"inventory count adjustments",
						"damaged stock",
						"purchase receiving and cost propagation",
						"sales stock deduction",
						"sale return stock restoration",
						"repair part consumption and removal restoration",
						"audit user attribution and timestamps",
						"transaction rollback on sale, adjustment, and purchase receiving failures",
					],
					visibleInventoryNames: namesOf(rowsOf(await getInventory({ search: token, page: 1, pageSize: 100 }))),
				},
				null,
				2,
			),
		);
	});
	diagnostics.log("inventory:assertions:done");
};

run()
	.catch((error) => {
		console.error("Inventory write-path regression suite failed:", error);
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
