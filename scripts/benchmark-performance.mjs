import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import Database from "better-sqlite3";

const rows = Math.min(100_000, Math.max(10_000, Number.parseInt(process.env.PERF_ROWS || "10000", 10) || 10_000));
const databasePath = path.join(os.tmpdir(), `uno-lite-performance-${process.pid}-${rows}.db`);
const db = new Database(databasePath);

const percentile = (values, fraction) => {
	const ordered = [...values].sort((left, right) => left - right);
	return ordered[Math.min(ordered.length - 1, Math.floor(ordered.length * fraction))];
};

const benchmark = (name, sql, params = []) => {
	const statement = db.prepare(sql);
	for (let index = 0; index < 5; index += 1) statement.all(...params);
	const samples = [];
	for (let index = 0; index < 40; index += 1) {
		const startedAt = performance.now();
		statement.all(...params);
		samples.push(performance.now() - startedAt);
	}
	return {
		name,
		p50Ms: Number(percentile(samples, 0.5).toFixed(3)),
		p95Ms: Number(percentile(samples, 0.95).toFixed(3)),
		plan: db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...params).map((entry) => entry.detail),
	};
};

try {
	db.pragma("journal_mode = WAL");
	db.pragma("synchronous = NORMAL");
	db.exec(`
		CREATE TABLE Sale (id INTEGER PRIMARY KEY, status TEXT NOT NULL, paidAt TEXT NOT NULL, finalAmount REAL NOT NULL);
		CREATE TABLE Invoice (id INTEGER PRIMARY KEY, deletedAt TEXT, status TEXT NOT NULL, createdAt TEXT NOT NULL, total REAL NOT NULL);
		CREATE TABLE Expense (id INTEGER PRIMARY KEY, deletedAt TEXT, paidAt TEXT NOT NULL, amount REAL NOT NULL);
		CREATE TABLE audit_logs (id INTEGER PRIMARY KEY, timestamp TEXT NOT NULL, user_id INTEGER NOT NULL, action TEXT NOT NULL, module TEXT NOT NULL, new_value TEXT);
		CREATE INDEX Sale_status_paidAt_idx ON Sale(status, paidAt);
		CREATE INDEX Invoice_deletedAt_status_createdAt_idx ON Invoice(deletedAt, status, createdAt);
		CREATE INDEX Expense_deletedAt_paidAt_idx ON Expense(deletedAt, paidAt);
		CREATE INDEX audit_logs_timestamp_idx ON audit_logs(timestamp);
		CREATE INDEX audit_logs_action_timestamp_idx ON audit_logs(action, timestamp);
		CREATE INDEX audit_logs_user_timestamp_idx ON audit_logs(user_id, timestamp);
	`);

	const insertSale = db.prepare("INSERT INTO Sale VALUES (?, ?, ?, ?)");
	const insertInvoice = db.prepare("INSERT INTO Invoice VALUES (?, ?, ?, ?, ?)");
	const insertExpense = db.prepare("INSERT INTO Expense VALUES (?, ?, ?, ?)");
	const insertAudit = db.prepare("INSERT INTO audit_logs VALUES (?, ?, ?, ?, ?, ?)");
	const seed = db.transaction(() => {
		for (let id = 1; id <= rows; id += 1) {
			const timestamp = new Date(Date.UTC(2026, 0, (id % 365) + 1, 12)).toISOString().replace("T", " ").slice(0, 19);
			insertSale.run(id, id % 17 === 0 ? "VOIDED" : "COMPLETED", timestamp, id % 2000);
			insertInvoice.run(id, id % 29 === 0 ? timestamp : null, id % 7 === 0 ? "PARTIAL" : "PAID", timestamp, id % 2500);
			insertExpense.run(id, id % 31 === 0 ? timestamp : null, timestamp, id % 700);
			insertAudit.run(
				id,
				timestamp,
				(id % 8) + 1,
				id % 5 === 0 ? "SALE_COMPLETED" : "INVENTORY_UPDATED",
				id % 5 === 0 ? "Sales" : "Inventory",
				JSON.stringify({ finalAmount: id % 2000 }),
			);
		}
	});
	seed();
	db.exec("ANALYZE;");

	const from = "2026-01-01 00:00:00";
	const to = "2026-12-31 23:59:59";
	const results = [
		benchmark("dashboard sales", "SELECT COUNT(*), SUM(finalAmount) FROM Sale WHERE status = ? AND paidAt BETWEEN ? AND ?", ["COMPLETED", from, to]),
		benchmark("invoice report", "SELECT status, COUNT(*), SUM(total) FROM Invoice WHERE deletedAt IS NULL AND createdAt BETWEEN ? AND ? GROUP BY status", [from, to]),
		benchmark("expense report", "SELECT SUM(amount) FROM Expense WHERE deletedAt IS NULL AND paidAt BETWEEN ? AND ?", [from, to]),
		benchmark("audit summary", "SELECT COUNT(*) FROM audit_logs WHERE timestamp BETWEEN ? AND ?", [from, to]),
		benchmark("audit action", "SELECT COUNT(*) FROM audit_logs WHERE action = ? AND timestamp BETWEEN ? AND ?", ["SALE_COMPLETED", from, to]),
	];

	console.log(JSON.stringify({ rows, databasePath, results }, null, 2));
} finally {
	db.close();
	await fs.rm(databasePath, { force: true });
	await fs.rm(`${databasePath}-shm`, { force: true });
	await fs.rm(`${databasePath}-wal`, { force: true });
}
