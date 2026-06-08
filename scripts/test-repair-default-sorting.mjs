import { app } from "electron";
import { sortRepairsByDefaultQueue } from "../src/database.js";

const assertOrThrow = (condition, message) => {
	if (!condition) {
		throw new Error(message);
	}
};

const statuses = (rows) => rows.map((row) => row.status);

const rows = [
	{ id: 1, status: "CANCELLED", receivedAt: "2026-05-29T12:00:00.000Z" },
	{ id: 2, status: "DELIVERED", receivedAt: "2026-05-29T11:00:00.000Z" },
	{ id: 3, status: "READY", receivedAt: "2026-05-29T10:00:00.000Z" },
	{ id: 4, status: "IN_REPAIR", receivedAt: "2026-05-28T09:00:00.000Z" },
	{ id: 5, status: "WAITING_PARTS", receivedAt: "2026-05-29T08:00:00.000Z" },
	{ id: 6, status: "DIAGNOSING", receivedAt: "2026-05-29T07:00:00.000Z" },
	{ id: 7, status: "RECEIVED", receivedAt: "2026-05-27T06:00:00.000Z" },
	{ id: 8, status: "IN_REPAIR", receivedAt: "2026-05-29T13:00:00.000Z" },
];

const sorted = sortRepairsByDefaultQueue(rows);

assertOrThrow(
	JSON.stringify(statuses(sorted)) ===
		JSON.stringify([
			"RECEIVED",
			"DIAGNOSING",
			"WAITING_PARTS",
			"IN_REPAIR",
			"IN_REPAIR",
			"READY",
			"DELIVERED",
			"CANCELLED",
		]),
	"Default repair queue status priority order is incorrect.",
);
assertOrThrow(
	sorted[3].id === 8 && sorted[4].id === 4,
	"Repairs with the same status should sort by newest date first.",
);
assertOrThrow(sorted.at(-1)?.status === "CANCELLED", "Cancelled/returned repairs should stay at the end.");

console.log("Repair default sorting checks passed.");
app.exit(0);
