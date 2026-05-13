import assert from "node:assert/strict";
import fs from "node:fs/promises";
import fssync from "node:fs";
import os from "node:os";
import path from "node:path";

import Database from "better-sqlite3";

const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "uno-inventory-adjust-"));
const testDbPath = path.join(tempDir, "database.sqlite");
await fs.copyFile(path.join(process.cwd(), "prisma", "phonefixpro.db"), testDbPath);

const db = new Database(testDbPath);
db.pragma("foreign_keys = ON");

const run = (sql) => db.exec(sql);
const get = (sql, ...params) => db.prepare(sql).get(...params);
const all = (sql, ...params) => db.prepare(sql).all(...params);

const addColumnIfMissing = (tableName, columnName, definition) => {
	const columns = all(`PRAGMA table_info("${tableName}")`);
	if (!columns.some((column) => column.name === columnName)) {
		run(`ALTER TABLE "${tableName}" ADD COLUMN "${columnName}" ${definition};`);
	}
};

try {
	run(`
		CREATE TABLE IF NOT EXISTS "InventoryItem" (
			"id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
			"name" TEXT NOT NULL,
			"sku" TEXT NOT NULL,
			"barcode" TEXT,
			"imagePath" TEXT,
			"category" TEXT NOT NULL,
			"type" TEXT NOT NULL,
			"brand" TEXT,
			"model" TEXT,
			"costPrice" REAL NOT NULL DEFAULT 0,
			"sellPrice" REAL NOT NULL DEFAULT 0,
			"quantity" INTEGER NOT NULL DEFAULT 0,
			"minQuantity" INTEGER NOT NULL DEFAULT 0,
			"supplierId" INTEGER,
			"deletedAt" DATETIME,
			"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			"updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		);
		CREATE UNIQUE INDEX IF NOT EXISTS "InventoryItem_sku_key" ON "InventoryItem"("sku");
		CREATE TABLE IF NOT EXISTS "SaleItem" (
			"id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
			"saleId" INTEGER NOT NULL DEFAULT 0,
			"inventoryItemId" INTEGER NOT NULL,
			"quantity" INTEGER NOT NULL,
			"unitPrice" REAL NOT NULL DEFAULT 0,
			"unitCost" REAL NOT NULL DEFAULT 0,
			"subtotal" REAL NOT NULL DEFAULT 0,
			"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		);
		CREATE TABLE IF NOT EXISTS "StockAdjustmentLog" (
			"id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
			"inventoryItemId" INTEGER NOT NULL,
			"delta" INTEGER NOT NULL,
			"reason" TEXT NOT NULL,
			"note" TEXT,
			"relatedRepairJobId" INTEGER,
			"relatedSaleId" INTEGER,
			"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem"("id") ON DELETE CASCADE
		);
		CREATE TABLE IF NOT EXISTS "InventoryAdjustment" (
			"id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
			"inventoryItemId" INTEGER NOT NULL,
			"adjustmentType" TEXT NOT NULL,
			"systemQuantityBefore" INTEGER NOT NULL,
			"actualQuantity" INTEGER NOT NULL,
			"differenceQuantity" INTEGER NOT NULL,
			"unitCost" REAL NOT NULL DEFAULT 0,
			"totalCostImpact" REAL NOT NULL DEFAULT 0,
			"reason" TEXT NOT NULL,
			"notes" TEXT,
			"userId" INTEGER,
			"userName" TEXT,
			"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem"("id") ON DELETE RESTRICT
		);
		CREATE TABLE IF NOT EXISTS "DamagedStock" (
			"id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
			"inventoryItemId" INTEGER NOT NULL,
			"quantity" INTEGER NOT NULL,
			"unitCost" REAL NOT NULL DEFAULT 0,
			"totalLoss" REAL NOT NULL DEFAULT 0,
			"reason" TEXT NOT NULL,
			"notes" TEXT,
			"userId" INTEGER,
			"userName" TEXT,
			"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem"("id") ON DELETE RESTRICT
		);
	`);
	for (const [columnName, definition] of Object.entries({
		quantityBefore: "INTEGER",
		quantityAfter: "INTEGER",
		unitCost: "REAL NOT NULL DEFAULT 0",
		totalCost: "REAL NOT NULL DEFAULT 0",
		referenceType: "TEXT",
		referenceId: "INTEGER",
		userId: "INTEGER",
		userName: "TEXT",
	})) {
		addColumnIfMissing("StockAdjustmentLog", columnName, definition);
	}

	const uniqueSku = (name) =>
		`TEST-${name}-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
	const insertTestItem = (name, quantity, costPrice) => {
		const sku = uniqueSku(name);
		db.prepare(
			`INSERT INTO "InventoryItem"
			 ("name", "sku", "barcode", "category", "type", "costPrice", "sellPrice",
			  "quantity", "minQuantity", "createdAt", "updatedAt")
			 VALUES (?, ?, ?, 'Test', 'FOR_SALE', ?, ?, ?, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);`,
		).run(name, sku, sku, costPrice, costPrice * 2, quantity);
		return get(`SELECT id FROM "InventoryItem" WHERE sku = ? LIMIT 1;`, sku).id;
	};

	const createStockMovement = ({
		itemId,
		delta,
		reason,
		quantityBefore,
		quantityAfter,
		unitCost,
		totalCost,
		referenceType,
		referenceId,
	}) => {
		db.prepare(
			`INSERT INTO "StockAdjustmentLog"
			 ("inventoryItemId", "delta", "reason", "note", "relatedRepairJobId", "relatedSaleId",
			  "quantityBefore", "quantityAfter", "unitCost", "totalCost",
			  "referenceType", "referenceId", "userId", "userName", "createdAt")
			 VALUES (?, ?, ?, NULL, NULL, NULL, ?, ?, ?, ?, ?, ?, 1, 'Admin', CURRENT_TIMESTAMP);`,
		).run(
			itemId,
			delta,
			reason,
			quantityBefore,
			quantityAfter,
			unitCost,
			totalCost,
			referenceType,
			referenceId,
		);
	};

	const createDamaged = db.transaction((itemId, quantity, reason) => {
		const item = get(`SELECT * FROM "InventoryItem" WHERE id = ?;`, itemId);
		if (quantity > item.quantity) {
			throw new Error("Damaged quantity cannot exceed available stock.");
		}
		const afterQuantity = item.quantity - quantity;
		const totalLoss = quantity * Number(item.costPrice);
		const info = db.prepare(
			`INSERT INTO "DamagedStock"
			 ("inventoryItemId", "quantity", "unitCost", "totalLoss", "reason", "userId", "userName")
			 VALUES (?, ?, ?, ?, ?, 1, 'Admin');`,
		).run(itemId, quantity, Number(item.costPrice), totalLoss, reason);
		db.prepare(`UPDATE "InventoryItem" SET quantity = ? WHERE id = ?;`).run(
			afterQuantity,
			itemId,
		);
		createStockMovement({
			itemId,
			delta: -quantity,
			reason: "DAMAGED_STOCK",
			quantityBefore: item.quantity,
			quantityAfter: afterQuantity,
			unitCost: Number(item.costPrice),
			totalCost: totalLoss,
			referenceType: "damaged_stock",
			referenceId: info.lastInsertRowid,
		});
	});

	const createAdjustment = db.transaction((itemId, actualQuantity, reason) => {
		const item = get(`SELECT * FROM "InventoryItem" WHERE id = ?;`, itemId);
		const difference = actualQuantity - item.quantity;
		if (difference === 0) {
			throw new Error("No adjustment was created.");
		}
		const totalCostImpact = Math.abs(difference) * Number(item.costPrice);
		const info = db.prepare(
			`INSERT INTO "InventoryAdjustment"
			 ("inventoryItemId", "adjustmentType", "systemQuantityBefore", "actualQuantity",
			  "differenceQuantity", "unitCost", "totalCostImpact", "reason", "userId", "userName")
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'Admin');`,
		).run(
			itemId,
			difference > 0 ? "increase" : "decrease",
			item.quantity,
			actualQuantity,
			difference,
			Number(item.costPrice),
			totalCostImpact,
			reason,
		);
		db.prepare(`UPDATE "InventoryItem" SET quantity = ? WHERE id = ?;`).run(
			actualQuantity,
			itemId,
		);
		createStockMovement({
			itemId,
			delta: difference,
			reason:
				difference > 0
					? "INVENTORY_ADJUSTMENT_IN"
					: "INVENTORY_ADJUSTMENT_OUT",
			quantityBefore: item.quantity,
			quantityAfter: actualQuantity,
			unitCost: Number(item.costPrice),
			totalCost: totalCostImpact,
			referenceType: "inventory_adjustment",
			referenceId: info.lastInsertRowid,
		});
	});

	const damagedItemId = insertTestItem("Damaged stock case", 10, 100);
	createDamaged(damagedItemId, 2, "كسر");
	assert.equal(get(`SELECT quantity FROM "InventoryItem" WHERE id = ?;`, damagedItemId).quantity, 8);
	assert.equal(
		Number(get(`SELECT "totalLoss" FROM "DamagedStock" WHERE "inventoryItemId" = ?;`, damagedItemId).totalLoss),
		200,
	);

	const shortageItemId = insertTestItem("Inventory shortage case", 10, 100);
	createAdjustment(shortageItemId, 7, "جرد فعلي");
	assert.equal(get(`SELECT quantity FROM "InventoryItem" WHERE id = ?;`, shortageItemId).quantity, 7);
	const shortage = get(
		`SELECT "differenceQuantity", "totalCostImpact" FROM "InventoryAdjustment" WHERE "inventoryItemId" = ?;`,
		shortageItemId,
	);
	assert.equal(shortage.differenceQuantity, -3);
	assert.equal(Number(shortage.totalCostImpact), 300);

	const gainItemId = insertTestItem("Inventory gain case", 10, 100);
	createAdjustment(gainItemId, 12, "جرد فعلي");
	assert.equal(get(`SELECT quantity FROM "InventoryItem" WHERE id = ?;`, gainItemId).quantity, 12);
	const gain = get(
		`SELECT "differenceQuantity", "totalCostImpact" FROM "InventoryAdjustment" WHERE "inventoryItemId" = ?;`,
		gainItemId,
	);
	assert.equal(gain.differenceQuantity, 2);
	assert.equal(Number(gain.totalCostImpact), 200);
	assert.equal(
		get(
			`SELECT COUNT(*) as count FROM "SaleItem" WHERE "inventoryItemId" IN (?, ?, ?);`,
			damagedItemId,
			shortageItemId,
			gainItemId,
		).count,
		0,
	);

	assert.throws(() => createDamaged(damagedItemId, 99, "تجاوز المتاح"), /available stock/i);

	const reportTotals = get(
		`SELECT
		    (SELECT COALESCE(SUM("totalLoss"), 0) FROM "DamagedStock"
		     WHERE "inventoryItemId" = ?) as damagedLosses,
		    (SELECT COALESCE(SUM("totalCostImpact"), 0) FROM "InventoryAdjustment"
		     WHERE "inventoryItemId" = ? AND "adjustmentType" = 'decrease') as shortageLosses,
		    (SELECT COALESCE(SUM("totalCostImpact"), 0) FROM "InventoryAdjustment"
		     WHERE "inventoryItemId" = ? AND "adjustmentType" = 'increase') as inventoryGains;`,
		damagedItemId,
		shortageItemId,
		gainItemId,
	);
	assert.equal(Number(reportTotals.damagedLosses), 200);
	assert.equal(Number(reportTotals.shortageLosses), 300);
	assert.equal(Number(reportTotals.inventoryGains), 200);

	const movementRows = all(
		`SELECT reason, delta, "quantityBefore", "quantityAfter", "totalCost"
		 FROM "StockAdjustmentLog"
		 WHERE "inventoryItemId" IN (?, ?, ?)
		 ORDER BY id ASC;`,
		damagedItemId,
		shortageItemId,
		gainItemId,
	);
	assert.deepEqual(
		movementRows.map((row) => row.reason),
		["DAMAGED_STOCK", "INVENTORY_ADJUSTMENT_OUT", "INVENTORY_ADJUSTMENT_IN"],
	);

	const integrity = get(`PRAGMA integrity_check;`);
	assert.equal(integrity.integrity_check, "ok");

	console.log(
		JSON.stringify(
			{
				ok: true,
				testDbPath,
				damagedLosses: reportTotals.damagedLosses,
				shortageLosses: reportTotals.shortageLosses,
				inventoryGains: reportTotals.inventoryGains,
			},
			null,
			2,
		),
	);
} finally {
	db.close();
	if (fssync.existsSync(tempDir)) {
		await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
	}
}
