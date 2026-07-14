import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { app } from "electron";
import { createTestDiagnostics } from "./test-infra-diagnostics.mjs";

let tempDir = "";
let testDbPath = "";
const diagnostics = createTestDiagnostics("inventory-readonly-parity");
diagnostics.installProcessHandlers();
diagnostics.log("module:loaded");

let closeDatabase;
let createInventoryCategory;
let createInventoryItem;
let createSupplier;
let getInventory;
let getInventoryByCode;
let getInventoryById;
let getInventoryStockCounts;
let getPosInventoryProducts;
let initializeDatabase;

const loadDatabaseFacade = async () => {
	diagnostics.log("database:import:start");
	({
		closeDatabase,
		createInventoryCategory,
		createInventoryItem,
		createSupplier,
		getInventory,
		getInventoryByCode,
		getInventoryById,
		getInventoryStockCounts,
		getPosInventoryProducts,
		initializeDatabase,
	} = await import("../src/database.js"));
	diagnostics.log("database:import:done");
};

const byName = (rows, name) => rows.find((row) => row.name === name);
const ids = (rows) => rows.map((row) => row.id);
const names = (rows) => rows.map((row) => row.name);
const toArabicIndicDigits = (value) =>
	`${value}`.replace(/\d/g, (digit) => String.fromCharCode(0x0660 + Number(digit)));

const assertIncludesOnly = (rows, expectedIds, message) => {
	assert.deepEqual(new Set(ids(rows)), new Set(expectedIds), message);
};

const assertHasDtoShape = (row) => {
	for (const key of [
		"id",
		"name",
		"sku",
		"barcode",
		"category",
		"type",
		"costPrice",
		"sellPrice",
		"quantity",
		"minQuantity",
		"supplierId",
		"stockStatus",
		"supplier",
	]) {
		assert.ok(Object.hasOwn(row, key), `Inventory DTO should expose ${key}.`);
	}
};

const seedInventory = async () => {
	const token = `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
	const categories = {
		phones: await createInventoryCategory({ name: `Parity Phones ${token}` }),
		parts: await createInventoryCategory({ name: `Parity Parts ${token}` }),
		shared: await createInventoryCategory({ name: `Parity Shared ${token}` }),
		tools: await createInventoryCategory({ name: `Parity Tools ${token}` }),
	};
	const suppliers = {
		alpha: await createSupplier({
			name: `Parity Alpha Supplier ${token}`,
			contactPerson: "Alpha Contact",
			phone: `555100${token}`,
		}),
		beta: await createSupplier({
			name: `Parity Beta Supplier ${token}`,
			contactPerson: "Beta Contact",
			phone: `555200${token}`,
		}),
	};

	const alphaPhone = await createInventoryItem({
		name: `Alpha Phone Screen ${token}`,
		sku: `PAR-ALPHA-${token}`,
		barcode: `880100${token}`,
		category: categories.phones.name,
		categories: [categories.phones.name, categories.shared.name],
		type: "FOR_SALE",
		brand: "Acme",
		model: "A1",
		costPrice: 40,
		sellPrice: 90,
		quantity: 12,
		minQuantity: 3,
		supplierId: suppliers.alpha.id,
	});
	const bravoBattery = await createInventoryItem({
		name: `Bravo Battery ${token}`,
		sku: `PAR-BRAVO-${token}`,
		barcode: `880200${token}`,
		category: categories.parts.name,
		categories: [categories.parts.name],
		type: "FOR_SALE",
		brand: "Bravo",
		model: "B2",
		costPrice: 18,
		sellPrice: 45,
		quantity: 2,
		minQuantity: 5,
		supplierId: suppliers.beta.id,
	});
	const charlieCable = await createInventoryItem({
		name: `Charlie Cable ${token}`,
		sku: `PAR-CHARLIE-${token}`,
		barcode: `880300${token}`,
		category: categories.shared.name,
		categories: [categories.shared.name],
		type: "BOTH",
		brand: "CableCo",
		model: "C3",
		costPrice: 6,
		sellPrice: 16,
		quantity: 0,
		minQuantity: 2,
		supplierId: suppliers.alpha.id,
	});
	const deltaTool = await createInventoryItem({
		name: `Delta Bench Tool ${token}`,
		sku: `PAR-DELTA-${token}`,
		barcode: `880400${token}`,
		category: categories.tools.name,
		categories: [categories.tools.name],
		type: "INTERNAL_USE",
		brand: "ToolPro",
		model: "D4",
		costPrice: 120,
		sellPrice: 0,
		quantity: 7,
		minQuantity: 1,
		supplierId: suppliers.beta.id,
	});
	const echoShared = await createInventoryItem({
		name: `Echo Shared Adapter ${token}`,
		sku: `PAR-ECHO-${token}`,
		barcode: `880500${token}`,
		category: categories.parts.name,
		categories: [categories.parts.name, categories.shared.name],
		type: "BOTH",
		brand: "AdapterWorks",
		model: "E5",
		costPrice: 9,
		sellPrice: 24,
		quantity: 25,
		minQuantity: 4,
		supplierId: suppliers.beta.id,
	});

	return {
		token,
		categories,
		suppliers,
		items: {
			alphaPhone,
			bravoBattery,
			charlieCable,
			deltaTool,
			echoShared,
		},
	};
};

const run = async () => {
	diagnostics.log("temp-db:create:start");
	tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "uno-inventory-readonly-parity-"));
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

	diagnostics.log("inventory:seed:start");
	const { token, categories, suppliers, items } = await seedInventory();
	diagnostics.log("inventory:seed:done", { token });
	diagnostics.log("inventory:assertions:start");
	const allList = await getInventory({ page: 1, pageSize: 20, sortBy: "name", sortOrder: "asc" });
	assert.equal(allList.total, 5, "Inventory list should include seeded active items.");
	assert.equal(allList.page, 1);
	assert.equal(allList.pageSize, 20);
	assert.equal(allList.totalPages, 1);
	assert.deepEqual(names(allList.rows), [
		items.alphaPhone.name,
		items.bravoBattery.name,
		items.charlieCable.name,
		items.deltaTool.name,
		items.echoShared.name,
	]);
	assertHasDtoShape(allList.rows[0]);
	assert.equal(byName(allList.rows, items.alphaPhone.name).type, "FOR_SALE");
	assert.equal(byName(allList.rows, items.alphaPhone.name).supplier?.id, suppliers.alpha.id);

	assertIncludesOnly(
		(await getInventory({ search: "Phone Screen", page: 1, pageSize: 10 })).rows,
		[items.alphaPhone.id],
		"Inventory search by name should find the matching item.",
	);
	assertIncludesOnly(
		(await getInventory({ search: items.bravoBattery.sku, page: 1, pageSize: 10 })).rows,
		[items.bravoBattery.id],
		"Inventory search by SKU should find the matching item.",
	);
	assertIncludesOnly(
		(await getInventory({ search: "CableCo", page: 1, pageSize: 10 })).rows,
		[items.charlieCable.id],
		"Inventory search by brand should find the matching item.",
	);
	assert.equal(
		(await getInventory({ search: items.alphaPhone.barcode, page: 1, pageSize: 10 })).total,
		0,
		"Main inventory search parity: barcode is not part of the list search fields.",
	);

	assertIncludesOnly(
		(await getInventory({ category: categories.phones.name, page: 1, pageSize: 10 })).rows,
		[items.alphaPhone.id],
		"Primary category filter should find matching inventory.",
	);
	assertIncludesOnly(
		(await getInventory({ category: categories.shared.name, page: 1, pageSize: 10 })).rows,
		[items.alphaPhone.id, items.charlieCable.id, items.echoShared.id],
		"Linked category filter should find attached inventory categories.",
	);
	const alphaDetail = await getInventoryById(items.alphaPhone.id);
	assert.deepEqual(
		alphaDetail.categories,
		[categories.phones.name, categories.shared.name],
		"Inventory detail should preserve primary and linked category attachment order.",
	);
	assert.equal(alphaDetail.category, categories.phones.name);

	assertIncludesOnly(
		(await getInventory({ supplierId: suppliers.alpha.id, page: 1, pageSize: 10 })).rows,
		[items.alphaPhone.id, items.charlieCable.id],
		"Supplier filter should return only inventory for that supplier.",
	);
	assertIncludesOnly(
		(await getInventory({ type: "FOR_SALE", page: 1, pageSize: 10 })).rows,
		[items.alphaPhone.id, items.bravoBattery.id, items.charlieCable.id, items.echoShared.id],
		"FOR_SALE inventory type filter should include for-sale and both items.",
	);
	assertIncludesOnly(
		(await getInventory({ type: "INTERNAL_USE", page: 1, pageSize: 10 })).rows,
		[items.charlieCable.id, items.deltaTool.id, items.echoShared.id],
		"INTERNAL_USE inventory type filter should include internal-use and both items.",
	);
	assertIncludesOnly(
		(await getInventory({ type: "BOTH", page: 1, pageSize: 10 })).rows,
		[items.charlieCable.id, items.echoShared.id],
		"BOTH inventory type filter should return only both-type items.",
	);

	assertIncludesOnly(
		(await getInventory({ stockState: "LOW", page: 1, pageSize: 10 })).rows,
		[items.bravoBattery.id],
		"LOW stock filter should include positive quantity at or below min quantity.",
	);
	assertIncludesOnly(
		(await getInventory({ stockState: "OUT", page: 1, pageSize: 10 })).rows,
		[items.charlieCable.id],
		"OUT stock filter should include zero-quantity items.",
	);
	assertIncludesOnly(
		(await getInventory({ stockState: "REFILL", page: 1, pageSize: 10 })).rows,
		[items.bravoBattery.id, items.charlieCable.id],
		"REFILL stock filter should include low and out-of-stock items.",
	);
	assert.equal((await getInventoryById(items.bravoBattery.id)).stockStatus, undefined);
	assert.equal(byName(allList.rows, items.alphaPhone.name).stockStatus, "OK");
	assert.equal(byName(allList.rows, items.bravoBattery.name).stockStatus, "LOW");
	assert.equal(byName(allList.rows, items.charlieCable.name).stockStatus, "OUT");

	const stockCounts = await getInventoryStockCounts();
	assert.equal(stockCounts.refill, 2, "Stock count refill should include low and out-of-stock items.");
	assert.equal(stockCounts.out, 1, "Stock count out should include only zero-quantity items.");

	assert.deepEqual(
		names((await getInventory({ sortBy: "quantity", sortOrder: "asc", page: 1, pageSize: 5 })).rows),
		[
			items.charlieCable.name,
			items.bravoBattery.name,
			items.deltaTool.name,
			items.alphaPhone.name,
			items.echoShared.name,
		],
		"Quantity sort should remain stable for ascending stock quantity.",
	);
	const pageOne = await getInventory({ sortBy: "name", sortOrder: "asc", page: 1, pageSize: 2 });
	const pageTwo = await getInventory({ sortBy: "name", sortOrder: "asc", page: 2, pageSize: 2 });
	const pageThree = await getInventory({ sortBy: "name", sortOrder: "asc", page: 3, pageSize: 2 });
	assert.deepEqual(names(pageOne.rows), [items.alphaPhone.name, items.bravoBattery.name]);
	assert.deepEqual(names(pageTwo.rows), [items.charlieCable.name, items.deltaTool.name]);
	assert.deepEqual(names(pageThree.rows), [items.echoShared.name]);
	assert.equal(pageOne.total, 5);
	assert.equal(pageOne.totalPages, 3);

	const posAll = await getPosInventoryProducts({ type: "FOR_SALE", page: 1, pageSize: 10 });
	assertIncludesOnly(
		posAll.rows,
		[items.alphaPhone.id, items.bravoBattery.id, items.charlieCable.id, items.echoShared.id],
		"POS FOR_SALE list should include saleable both-type items and preserve existing zero-stock inclusion.",
	);
	assert.equal(byName(posAll.rows, items.charlieCable.name).stockStatus, "OUT");
	assertIncludesOnly(
		(await getPosInventoryProducts({ search: items.echoShared.barcode, page: 1, pageSize: 10 })).rows,
		[items.echoShared.id],
		"POS search should find inventory by barcode.",
	);
	assertIncludesOnly(
		(
			await getPosInventoryProducts({
				search: toArabicIndicDigits(items.echoShared.barcode),
				page: 1,
				pageSize: 10,
			})
		).rows,
		[items.echoShared.id],
		"POS search should normalize Arabic-Indic barcode digits.",
	);
	assertIncludesOnly(
		(await getPosInventoryProducts({ category: categories.shared.name, page: 1, pageSize: 10 })).rows,
		[items.alphaPhone.id, items.charlieCable.id, items.echoShared.id],
		"POS category filter should include linked category attachments.",
	);

	assert.equal((await getInventoryByCode(items.alphaPhone.barcode)).id, items.alphaPhone.id);
	assert.equal((await getInventoryByCode(toArabicIndicDigits(items.alphaPhone.barcode))).id, items.alphaPhone.id);
	assert.equal((await getInventoryByCode(items.bravoBattery.sku.toLowerCase())).id, items.bravoBattery.id);
	assert.equal(await getInventoryByCode(`missing-${token}`), null);

	console.log("Inventory read-only parity test passed.");
	console.log(
		JSON.stringify(
			{
				database: testDbPath,
				covered: [
					"inventory list",
					"search by name/SKU/brand",
					"barcode behavior via POS search and exact lookup",
					"name and quantity sorting",
					"pagination",
					"category and linked-category filtering",
					"supplier filtering",
					"inventory type filtering",
					"low/out/refill stock filtering and counts",
					"POS product list behavior",
					"SKU lookup",
					"DTO shape",
				],
				priceCostSortSupported: false,
				inactiveItemsSupportedByPublicFacade: false,
			},
			null,
			2,
		),
	);
	diagnostics.log("inventory:assertions:done");
};

run()
	.catch((error) => {
		console.error("Inventory read-only parity test failed:", error);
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
