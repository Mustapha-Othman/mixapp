import path from "node:path";

import { app } from "electron";

const devDatabasePath = path.resolve(process.cwd(), "prisma", "dev.db");
process.env.DATABASE_URL = process.env.DATABASE_URL || `file:${devDatabasePath}`;

const { initializeDatabase, closeDatabase } = await import("../src/database.js");

const run = async () => {
	await app.whenReady();
	try {
		const report = await initializeDatabase();
		console.log(
			JSON.stringify(
				{
					databaseUrl: process.env.DATABASE_URL,
					report,
				},
				null,
				2,
			),
		);
	} finally {
		await closeDatabase().catch(() => {});
		app.exit(0);
	}
};

run().catch(async (error) => {
	console.error("Runtime database repair failed:", error);
	try {
		await closeDatabase().catch(() => {});
	} finally {
		app.exit(1);
	}
});
