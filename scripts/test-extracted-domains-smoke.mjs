import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { app } from "electron";
import { createTestDiagnostics } from "./test-infra-diagnostics.mjs";

let tempDir = "";
let testDbPath = "";
const diagnostics = createTestDiagnostics("extracted-domains-smoke");
diagnostics.installProcessHandlers();

let authenticateAppUser;
let closeDatabase;
let createAuthUser;
let createCustomer;
let createExpenseCategory;
let createInventoryCategory;
let createRepairServiceCatalogItem;
let createSupplier;
let createTechnician;
let deleteAuthUser;
let deleteCustomer;
let deleteExpenseCategory;
let deleteInventoryCategory;
let deleteSupplier;
let deleteTechnician;
let getAuthUserById;
let getAuthUsers;
let getCustomerById;
let getCustomers;
let getExpenseCategories;
let getInventoryCategories;
let getRepairServiceCatalog;
let getSettings;
let getSuppliers;
let getTechnicians;
let initializeDatabase;
let updateAuthUser;
let updateCustomer;
let updateExpenseCategory;
let updateInventoryCategory;
let updateRepairServiceCatalogItem;
let updateSettings;
let updateSupplier;
let updateTechnician;

const loadDatabaseFacade = async () => {
	diagnostics.log("database:import:start");
	({
		authenticateAppUser,
		closeDatabase,
		createAuthUser,
		createCustomer,
		createExpenseCategory,
		createInventoryCategory,
		createRepairServiceCatalogItem,
		createSupplier,
		createTechnician,
		deleteAuthUser,
		deleteCustomer,
		deleteExpenseCategory,
		deleteInventoryCategory,
		deleteSupplier,
		deleteTechnician,
		getAuthUserById,
		getAuthUsers,
		getCustomerById,
		getCustomers,
		getExpenseCategories,
		getInventoryCategories,
		getRepairServiceCatalog,
		getSettings,
		getSuppliers,
		getTechnicians,
		initializeDatabase,
		updateAuthUser,
		updateCustomer,
		updateExpenseCategory,
		updateInventoryCategory,
		updateRepairServiceCatalogItem,
		updateSettings,
		updateSupplier,
		updateTechnician,
	} = await import("../src/database.js"));
	diagnostics.log("database:import:done");
};

const assertListContains = (listResult, predicate, message) => {
	const rows = Array.isArray(listResult?.rows) ? listResult.rows : [];
	assert.ok(rows.some(predicate), message);
};

const assertListExcludes = (listResult, predicate, message) => {
	const rows = Array.isArray(listResult?.rows) ? listResult.rows : [];
	assert.ok(!rows.some(predicate), message);
};

const run = async () => {
	diagnostics.log("temp-db:create:start");
	tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "uno-extracted-domains-"));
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

	diagnostics.log("core-domains:start");
	const token = `${Date.now()}${Math.floor(Math.random() * 100000)}`;
	const usersBefore = await getAuthUsers();
	const adminUser = usersBefore.find((user) => user.username === "admin");
	assert.ok(adminUser?.id, "Default admin user should exist.");

	const createdUser = await createAuthUser({
		username: `smoke_user_${token}`,
		pin: "2468",
		displayName: "Smoke User",
		role: "CASHIER",
	});
	assert.equal(createdUser.username, `smoke_user_${token}`);
	assert.equal(createdUser.passwordHash, undefined, "User facade must not expose passwordHash.");

	const fetchedUser = await getAuthUserById(createdUser.id);
	assert.equal(fetchedUser.id, createdUser.id);
	const updatedUser = await updateAuthUser(createdUser.id, {
		displayName: "Smoke User Updated",
		role: "TECHNICIAN",
	});
	assert.equal(updatedUser.displayName, "Smoke User Updated");
	assert.equal(updatedUser.role, "TECHNICIAN");
	const authenticatedUser = await authenticateAppUser({
		username: `smoke_user_${token}`,
		pin: "2468",
	});
	assert.equal(authenticatedUser.id, createdUser.id);
	await deleteAuthUser(createdUser.id, adminUser.id);
	const disabledUser = await getAuthUserById(createdUser.id);
	assert.equal(disabledUser.isActive, false);

	const originalSettings = await getSettings();
	const updatedSettings = await updateSettings({
		shopName: `Smoke Shop ${token}`,
	});
	assert.equal(updatedSettings.shopName, `Smoke Shop ${token}`);
	await updateSettings({
		shopName: originalSettings?.shopName || "Uno Lite System",
	});

	const createdCustomer = await createCustomer({
		name: `Smoke Customer ${token}`,
		phone: `SMK-555-${token}`,
		email: `customer-${token}@example.test`,
		address: "Smoke Address",
	});
	assert.equal(createdCustomer.name, `Smoke Customer ${token}`);
	const fetchedCustomer = await getCustomerById(createdCustomer.id);
	assert.equal(fetchedCustomer.id, createdCustomer.id);
	const updatedCustomer = await updateCustomer(createdCustomer.id, {
		name: `Smoke Customer Updated ${token}`,
		phone: `SMK-556-${token}`,
	});
	assert.equal(updatedCustomer.name, `Smoke Customer Updated ${token}`);
	assertListContains(
		await getCustomers({ search: `SMK-556-${token}`, page: 1, pageSize: 5 }),
		(row) => row.id === createdCustomer.id,
		"Customer search should find updated customer.",
	);
	assert.ok(
		Array.isArray((await getCustomers({ search: "999999999999999999999999", page: 1, pageSize: 5 })).rows),
		"Large numeric customer search should not overflow id filtering.",
	);
	await deleteCustomer(createdCustomer.id);
	await assert.rejects(() => getCustomerById(createdCustomer.id), /Customer not found/);

	const createdSupplier = await createSupplier({
		name: `Smoke Supplier ${token}`,
		contactPerson: "Smoke Contact",
		phone: `777${token}`,
		email: `supplier-${token}@example.test`,
		address: "Supplier Address",
	});
	const updatedSupplier = await updateSupplier(createdSupplier.id, {
		name: `Smoke Supplier Updated ${token}`,
		contactPerson: "Updated Contact",
		phone: `778${token}`,
	});
	assert.equal(updatedSupplier.name, `Smoke Supplier Updated ${token}`);
	assertListContains(
		await getSuppliers({ search: `778${token}`, page: 1, pageSize: 5 }),
		(row) => row.id === createdSupplier.id,
		"Supplier search should find updated supplier.",
	);
	await deleteSupplier(createdSupplier.id);
	assertListExcludes(
		await getSuppliers({ search: `Smoke Supplier Updated ${token}`, page: 1, pageSize: 5 }),
		(row) => row.id === createdSupplier.id,
		"Supplier delete should hide the supplier from active search.",
	);
	diagnostics.log("core-domains:done", { token });
};

run()
	.then(async () => {
		diagnostics.log("secondary-domains:start");
		const token = path.basename(tempDir).replace(/^uno-extracted-domains-/, "");

		const technician = await createTechnician({
			name: `Smoke Technician ${token}`,
			phone: `888${token}`,
			specialty: "Diagnostics",
		});
		const updatedTechnician = await updateTechnician(technician.id, {
			name: `Smoke Technician Updated ${token}`,
			specialty: "Board Repair",
		});
		assert.equal(updatedTechnician.specialty, "Board Repair");
		assertListContains(
			await getTechnicians({ search: "Board Repair", page: 1, pageSize: 5 }),
			(row) => row.id === technician.id,
			"Technician search should find updated technician.",
		);
		await deleteTechnician(technician.id);

		const inventoryCategory = await createInventoryCategory({ name: `Smoke Inventory ${token}` });
		const updatedInventoryCategory = await updateInventoryCategory(inventoryCategory.id, {
			name: `Smoke Inventory Updated ${token}`,
		});
		assert.equal(updatedInventoryCategory.name, `Smoke Inventory Updated ${token}`);
		assert.ok(
			(await getInventoryCategories()).some((row) => row.id === inventoryCategory.id),
			"Inventory category lookup should include updated category.",
		);
		await deleteInventoryCategory(inventoryCategory.id);

		const expenseCategory = await createExpenseCategory({ name: `Smoke Expense ${token}` });
		const updatedExpenseCategory = await updateExpenseCategory(expenseCategory.id, {
			name: `Smoke Expense Updated ${token}`,
		});
		assert.equal(updatedExpenseCategory.name, `Smoke Expense Updated ${token}`);
		assert.ok(
			(await getExpenseCategories()).some((row) => row.id === expenseCategory.id),
			"Expense category lookup should include updated category.",
		);
		await deleteExpenseCategory(expenseCategory.id);

		const serviceItem = await createRepairServiceCatalogItem({
			name: `Smoke Service ${token}`,
			defaultPrice: 125,
			defaultInternalCost: 45,
			description: "Smoke service catalog item",
			sortOrder: 2,
		});
		const updatedServiceItem = await updateRepairServiceCatalogItem(serviceItem.id, {
			name: `Smoke Service Updated ${token}`,
			isActive: false,
		});
		assert.equal(updatedServiceItem.name, `Smoke Service Updated ${token}`);
		assert.equal(updatedServiceItem.isActive, false);
		assert.ok(
			(await getRepairServiceCatalog({ includeInactive: true })).some((row) => row.id === serviceItem.id),
			"Repair service catalog includeInactive lookup should include inactive item.",
		);
		assert.ok(
			!(await getRepairServiceCatalog()).some((row) => row.id === serviceItem.id),
			"Repair service catalog default lookup should hide inactive item.",
		);
		diagnostics.log("secondary-domains:done", { token });

		console.log("Extracted domain smoke test passed.");
		console.log(
			JSON.stringify(
				{
					database: testDbPath,
					covered: [
						"users",
						"settings",
						"customers",
						"suppliers",
						"technicians",
						"inventory categories",
						"expense categories",
						"repair service catalog",
					],
				},
				null,
				2,
			),
		);
	})
	.catch((error) => {
		console.error("Extracted domain smoke test failed:", error);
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
