import { normalizeText, toNumber, toPositiveInteger } from "../utils.js";

export const normalizeInventoryCategoryName = (value) => {
	const category = normalizeText(value);
	if (!category) {
		throw new Error("Category name is required.");
	}
	if (category.length > 40) {
		throw new Error("Category name must be 40 characters or fewer.");
	}
	return category;
};

export const normalizeInventoryCategoryKey = (value) => normalizeInventoryCategoryName(value).toLowerCase();

export const normalizeExpenseCategoryName = (value) => {
	const category = normalizeText(value);
	if (!category) {
		throw new Error("Category name is required.");
	}
	if (category.length > 40) {
		throw new Error("Category name must be 40 characters or fewer.");
	}
	return category;
};

export const normalizeExpenseCategoryKey = (value) => normalizeExpenseCategoryName(value).toLowerCase();

export const getInventoryCategoryRows = async (prisma) => {
	const rows = await prisma.$queryRawUnsafe(
		`SELECT
			 c.id,
			 c.name,
			 c.nameKey,
			 c.createdAt,
			 c.updatedAt,
			 (
				 SELECT COUNT(DISTINCT l."inventoryItemId")
				 FROM "InventoryItemCategoryLink" l
				 INNER JOIN "InventoryItem" i
						 ON i.id = l."inventoryItemId"
		 WHERE i."deletedAt" IS NULL
			   AND TRIM(COALESCE(l."categoryName", '')) = c."name"
			 ) as itemCount
		 FROM "InventoryCategoryOption" c
		 WHERE c."deletedAt" IS NULL
		 ORDER BY c."name" COLLATE NOCASE ASC;`,
	);
	return (rows || []).map((row) => ({
		id: toNumber(row.id, 0),
		name: normalizeText(row.name),
		nameKey: normalizeText(row.nameKey),
		itemCount: toNumber(row.itemCount, 0),
		createdAt: row.createdAt,
		updatedAt: row.updatedAt,
	}));
};

export const getInventoryCategoryNames = async (prisma) => {
	const rows = await getInventoryCategoryRows(prisma);
	return rows.map((row) => row.name).filter(Boolean);
};

export const getExpenseCategoryRows = async (prisma) => {
	const rows = await prisma.$queryRawUnsafe(
		`SELECT
			 c.id,
			 c.name,
			 c.nameKey,
			 c.createdAt,
			 c.updatedAt,
			 (
				 SELECT COUNT(1)
				 FROM "Expense" e
				 WHERE e."deletedAt" IS NULL
				   AND TRIM(COALESCE(e."category", '')) = c."name"
			 ) as expenseCount
		 FROM "ExpenseCategoryOption" c
		 WHERE c."deletedAt" IS NULL
		 ORDER BY c."name" COLLATE NOCASE ASC;`,
	);
	return (rows || []).map((row) => ({
		id: toNumber(row.id, 0),
		name: normalizeText(row.name),
		nameKey: normalizeText(row.nameKey),
		expenseCount: toNumber(row.expenseCount, 0),
		createdAt: row.createdAt,
		updatedAt: row.updatedAt,
	}));
};

export const getExpenseCategoryNames = async (prisma) => {
	const rows = await getExpenseCategoryRows(prisma);
	return rows.map((row) => row.name).filter(Boolean);
};

export const getDefaultExpenseCategoryName = async (prisma) => {
	const rows = await prisma.$queryRawUnsafe(
		`SELECT name
		 FROM "ExpenseCategoryOption"
		 WHERE "deletedAt" IS NULL
		 ORDER BY CASE WHEN "nameKey" = 'other' THEN 0 ELSE 1 END, "name" COLLATE NOCASE ASC
		 LIMIT 1;`,
	);
	const categoryName = normalizeText(rows?.[0]?.name);
	return categoryName || "OTHER";
};

export const resolveExpenseCategoryForWrite = async (prisma, rawCategory, { fallbackToDefault = false } = {}) => {
	const normalizedValue = normalizeText(rawCategory);
	if (!normalizedValue) {
		if (!fallbackToDefault) {
			throw new Error("Category is required.");
		}
		const defaults = await getExpenseCategoryNames(prisma);
		if (defaults.length < 1) {
			throw new Error("No expense categories are configured.");
		}
		return defaults[0];
	}
	const categoryKey = normalizedValue.toLowerCase();
	const matchedRows = await prisma.$queryRawUnsafe(
		`SELECT name
		 FROM "ExpenseCategoryOption"
		 WHERE "nameKey" = ?
		   AND "deletedAt" IS NULL
		 LIMIT 1;`,
		categoryKey,
	);
	const resolvedName = normalizeText(matchedRows?.[0]?.name);
	if (!resolvedName) {
		throw new Error(`Category "${normalizedValue}" does not exist. Add it from Settings > Categories first.`);
	}
	return resolvedName;
};

export const normalizeInventoryCategoryValues = (rawCategories = [], rawCategory) => {
	const values = [];
	const pushValue = (rawValue) => {
		if (rawValue === null || rawValue === undefined) {
			return;
		}
		const parts = `${rawValue}`.split(/[|,;]/g);
		for (const part of parts) {
			const normalizedPart = normalizeText(part);
			if (normalizedPart) {
				values.push(normalizedPart);
			}
		}
	};
	if (Array.isArray(rawCategories)) {
		for (const value of rawCategories) {
			pushValue(value);
		}
	} else {
		pushValue(rawCategories);
	}
	pushValue(rawCategory);

	const uniqueValues = [];
	const seen = new Set();
	for (const value of values) {
		const key = value.toLowerCase();
		if (seen.has(key)) {
			continue;
		}
		seen.add(key);
		uniqueValues.push(value);
	}
	return uniqueValues;
};

export const resolveInventoryCategoriesForWrite = async (
	prisma,
	rawCategories,
	rawCategory,
	{ fallbackToDefault = false } = {},
) => {
	const normalizedValues = normalizeInventoryCategoryValues(rawCategories, rawCategory);
	if (normalizedValues.length < 1) {
		if (!fallbackToDefault) {
			throw new Error("Category is required.");
		}
		const defaults = await getInventoryCategoryNames(prisma);
		if (defaults.length < 1) {
			throw new Error("No inventory categories are configured.");
		}
		return [defaults[0]];
	}

	const keyOrder = normalizedValues.map((value) => value.toLowerCase());
	const placeholders = keyOrder.map(() => "?").join(", ");
	const matchedRows = await prisma.$queryRawUnsafe(
		`SELECT name, nameKey
		 FROM "InventoryCategoryOption"
		 WHERE "nameKey" IN (${placeholders})
		   AND "deletedAt" IS NULL;`,
		...keyOrder,
	);
	const matchedByKey = new Map();
	for (const row of matchedRows || []) {
		const rowName = normalizeText(row?.name);
		const rowKey = normalizeText(row?.nameKey).toLowerCase();
		if (!rowName || !rowKey) {
			continue;
		}
		matchedByKey.set(rowKey, rowName);
	}

	const resolved = [];
	for (const value of normalizedValues) {
		const key = value.toLowerCase();
		const matchedName = matchedByKey.get(key);
		if (!matchedName) {
			throw new Error(`Category "${value}" does not exist. Add it from Settings > Categories first.`);
		}
		if (!resolved.includes(matchedName)) {
			resolved.push(matchedName);
		}
	}
	if (resolved.length < 1) {
		throw new Error("Category is required.");
	}
	return resolved;
};

export const createCategoryService = ({ logDomainAction }) => {
	const getInventoryCategories = async (prisma) => getInventoryCategoryRows(prisma);

	const createInventoryCategory = async (prisma, payload) => {
		const categoryName = normalizeInventoryCategoryName(payload?.name);
		const categoryKey = normalizeInventoryCategoryKey(payload?.name);

		const activeRows = await prisma.$queryRawUnsafe(
			`SELECT id
			 FROM "InventoryCategoryOption"
			 WHERE "nameKey" = ?
			   AND "deletedAt" IS NULL
			 LIMIT 1;`,
			categoryKey,
		);
		if (Array.isArray(activeRows) && activeRows.length > 0) {
			throw new Error("Category already exists.");
		}

		const deletedRows = await prisma.$queryRawUnsafe(
			`SELECT id
			 FROM "InventoryCategoryOption"
			 WHERE "nameKey" = ?
			   AND "deletedAt" IS NOT NULL
			 LIMIT 1;`,
			categoryKey,
		);
		if (Array.isArray(deletedRows) && deletedRows.length > 0) {
			const deletedId = deletedRows[0].id;
			await prisma.$executeRawUnsafe(
				`UPDATE "InventoryCategoryOption"
				 SET "name"      = ?,
				     "deletedAt" = NULL,
				     "updatedAt" = CURRENT_TIMESTAMP
				 WHERE id = ?;`,
				categoryName,
				deletedId,
			);
		} else {
			await prisma.$executeRawUnsafe(
				`INSERT INTO "InventoryCategoryOption" ("name", "nameKey", "createdAt", "updatedAt")
				 VALUES (?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);`,
				categoryName,
				categoryKey,
			);
		}

		const rows = await getInventoryCategoryRows(prisma);
		const created = rows.find((row) => row.nameKey === categoryKey) || null;
		if (created) {
			await logDomainAction(prisma, {
				action: "SETTINGS_CHANGED",
				module: "Inventory",
				entityType: "category",
				entityId: created.id,
				entityLabel: created.name,
				newValue: created,
				details: `Inventory category "${created.name}" created.`,
			});
		}
		return created;
	};

	const updateInventoryCategory = async (prisma, id, payload) => {
		const categoryId = toPositiveInteger(id, "Category id");
		const nextName = normalizeInventoryCategoryName(payload?.name);
		const nextKey = normalizeInventoryCategoryKey(payload?.name);

		const existingRows = await prisma.$queryRawUnsafe(
			`SELECT id, name, nameKey
			 FROM "InventoryCategoryOption"
			 WHERE id = ?
			   AND "deletedAt" IS NULL
			 LIMIT 1;`,
			categoryId,
		);
		const existing = Array.isArray(existingRows) ? existingRows[0] : null;
		if (!existing) {
			throw new Error("Category not found.");
		}
		const currentName = normalizeText(existing.name);
		const currentKey = normalizeText(existing.nameKey);
		if (currentKey === nextKey) {
			if (currentName !== nextName) {
				await prisma.$executeRawUnsafe(
					`UPDATE "InventoryCategoryOption"
					 SET "name" = ?,
					     "updatedAt" = CURRENT_TIMESTAMP
					 WHERE id = ?;`,
					nextName,
					categoryId,
				);
				await prisma.$executeRawUnsafe(
					`UPDATE "InventoryItem"
					 SET "category" = ?,
					     "updatedAt" = CURRENT_TIMESTAMP
					 WHERE TRIM(COALESCE("category", '')) = ?;`,
					nextName,
					currentName,
				);
				await prisma.$executeRawUnsafe(
					`UPDATE "InventoryItemCategoryLink"
					 SET "categoryName" = ?
					 WHERE TRIM(COALESCE("categoryName", '')) = ?;`,
					nextName,
					currentName,
				);
			}
			const rows = await getInventoryCategoryRows(prisma);
			const updated = rows.find((row) => row.id === categoryId) || null;
			if (updated) {
				await logDomainAction(prisma, {
					action: "SETTINGS_CHANGED",
					module: "Inventory",
					entityType: "category",
					entityId: updated.id,
					entityLabel: updated.name,
					oldValue: { name: currentName, nameKey: currentKey },
					newValue: updated,
					details: `Inventory category renamed from "${currentName}" to "${updated.name}".`,
				});
			}
			return updated;
		}

		const duplicateRows = await prisma.$queryRawUnsafe(
			`SELECT id
			 FROM "InventoryCategoryOption"
			 WHERE "nameKey" = ?
			   AND "deletedAt" IS NULL
			 LIMIT 1;`,
			nextKey,
		);
		if (Array.isArray(duplicateRows) && duplicateRows.length > 0) {
			throw new Error("Another category with this name already exists.");
		}

		await prisma.$executeRawUnsafe(
			`DELETE FROM "InventoryCategoryOption"
			 WHERE "nameKey" = ?
			   AND "deletedAt" IS NOT NULL;`,
			nextKey,
		);

		await prisma.$transaction(async (tx) => {
			await tx.$executeRawUnsafe(
				`UPDATE "InventoryCategoryOption"
				 SET "name" = ?,
				     "nameKey" = ?,
				     "updatedAt" = CURRENT_TIMESTAMP
				 WHERE id = ?;`,
				nextName,
				nextKey,
				categoryId,
			);
			await tx.$executeRawUnsafe(
				`UPDATE "InventoryItem"
				 SET "category" = ?,
				     "updatedAt" = CURRENT_TIMESTAMP
				 WHERE TRIM(COALESCE("category", '')) = ?;`,
				nextName,
				currentName,
			);
			await tx.$executeRawUnsafe(
				`UPDATE "InventoryItemCategoryLink"
				 SET "categoryName" = ?
				 WHERE TRIM(COALESCE("categoryName", '')) = ?;`,
				nextName,
				currentName,
			);
		});

		const rows = await getInventoryCategoryRows(prisma);
		const updated = rows.find((row) => row.id === categoryId) || null;
		if (updated) {
			await logDomainAction(prisma, {
				action: "SETTINGS_CHANGED",
				module: "Inventory",
				entityType: "category",
				entityId: updated.id,
				entityLabel: updated.name,
				oldValue: { name: currentName, nameKey: currentKey },
				newValue: updated,
				details: `Inventory category renamed from "${currentName}" to "${updated.name}".`,
			});
		}
		return updated;
	};

	const deleteInventoryCategory = async (prisma, id) => {
		const categoryId = toPositiveInteger(id, "Category id");
		const rows = await getInventoryCategoryRows(prisma);
		const category = rows.find((row) => row.id === categoryId);
		if (!category) {
			throw new Error("Category not found.");
		}
		if (rows.length <= 1) {
			throw new Error("At least one category is required.");
		}
		if (toNumber(category.itemCount, 0) > 0) {
			throw new Error(
				`Category "${category.name}" is in use by ${category.itemCount} item(s). Reassign those products before deleting this category.`,
			);
		}
		await prisma.$executeRawUnsafe(
			`UPDATE "InventoryCategoryOption"
			 SET "deletedAt" = CURRENT_TIMESTAMP,
			     "updatedAt" = CURRENT_TIMESTAMP
			 WHERE id = ?;`,
			categoryId,
		);
		await logDomainAction(prisma, {
			action: "SETTINGS_CHANGED",
			module: "Inventory",
			entityType: "category",
			entityId: categoryId,
			entityLabel: category.name,
			oldValue: category,
			newValue: null,
			details: `Inventory category "${category.name}" deleted.`,
			isSuspicious: true,
		});
		return { ok: true };
	};

	const getExpenseCategories = async (prisma) => getExpenseCategoryRows(prisma);

	const createExpenseCategory = async (prisma, payload) => {
		const categoryName = normalizeExpenseCategoryName(payload?.name);
		const categoryKey = normalizeExpenseCategoryKey(payload?.name);

		const activeRows = await prisma.$queryRawUnsafe(
			`SELECT id
			 FROM "ExpenseCategoryOption"
			 WHERE "nameKey" = ?
			   AND "deletedAt" IS NULL
			 LIMIT 1;`,
			categoryKey,
		);
		if (Array.isArray(activeRows) && activeRows.length > 0) {
			throw new Error("Category already exists.");
		}

		const deletedRows = await prisma.$queryRawUnsafe(
			`SELECT id
			 FROM "ExpenseCategoryOption"
			 WHERE "nameKey" = ?
			   AND "deletedAt" IS NOT NULL
			 LIMIT 1;`,
			categoryKey,
		);
		if (Array.isArray(deletedRows) && deletedRows.length > 0) {
			await prisma.$executeRawUnsafe(
				`UPDATE "ExpenseCategoryOption"
				 SET "name" = ?,
				     "deletedAt" = NULL,
				     "updatedAt" = CURRENT_TIMESTAMP
				 WHERE id = ?;`,
				categoryName,
				deletedRows[0].id,
			);
		} else {
			await prisma.$executeRawUnsafe(
				`INSERT INTO "ExpenseCategoryOption" ("name", "nameKey", "createdAt", "updatedAt")
				 VALUES (?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);`,
				categoryName,
				categoryKey,
			);
		}

		const rows = await getExpenseCategoryRows(prisma);
		const created = rows.find((row) => row.nameKey === categoryKey) || null;
		if (created) {
			await logDomainAction(prisma, {
				action: "SETTINGS_CHANGED",
				module: "Expenses",
				entityType: "category",
				entityId: created.id,
				entityLabel: created.name,
				newValue: created,
				details: `Expense category "${created.name}" created.`,
			});
		}
		return created;
	};

	const updateExpenseCategory = async (prisma, id, payload) => {
		const categoryId = toPositiveInteger(id, "Category id");
		const nextName = normalizeExpenseCategoryName(payload?.name);
		const nextKey = normalizeExpenseCategoryKey(payload?.name);

		const existingRows = await prisma.$queryRawUnsafe(
			`SELECT id, name, nameKey
			 FROM "ExpenseCategoryOption"
			 WHERE id = ?
			   AND "deletedAt" IS NULL
			 LIMIT 1;`,
			categoryId,
		);
		const existing = Array.isArray(existingRows) ? existingRows[0] : null;
		if (!existing) {
			throw new Error("Category not found.");
		}
		const currentName = normalizeText(existing.name);
		const currentKey = normalizeText(existing.nameKey);

		if (currentKey === nextKey) {
			if (currentName !== nextName) {
				await prisma.$transaction(async (tx) => {
					await tx.$executeRawUnsafe(
						`UPDATE "ExpenseCategoryOption"
						 SET "name" = ?,
						     "updatedAt" = CURRENT_TIMESTAMP
						 WHERE id = ?;`,
						nextName,
						categoryId,
					);
					await tx.$executeRawUnsafe(
						`UPDATE "Expense"
						 SET "category" = ?,
						     "updatedAt" = CURRENT_TIMESTAMP
						 WHERE TRIM(COALESCE("category", '')) = ?;`,
						nextName,
						currentName,
					);
				});
			}
			const rows = await getExpenseCategoryRows(prisma);
			const updated = rows.find((row) => row.id === categoryId) || null;
			if (updated) {
				await logDomainAction(prisma, {
					action: "SETTINGS_CHANGED",
					module: "Expenses",
					entityType: "category",
					entityId: updated.id,
					entityLabel: updated.name,
					oldValue: { name: currentName, nameKey: currentKey },
					newValue: updated,
					details: `Expense category renamed from "${currentName}" to "${updated.name}".`,
				});
			}
			return updated;
		}

		const duplicateRows = await prisma.$queryRawUnsafe(
			`SELECT id
			 FROM "ExpenseCategoryOption"
			 WHERE "nameKey" = ?
			   AND "deletedAt" IS NULL
			 LIMIT 1;`,
			nextKey,
		);
		if (Array.isArray(duplicateRows) && duplicateRows.length > 0) {
			throw new Error("Another category with this name already exists.");
		}

		await prisma.$executeRawUnsafe(
			`DELETE FROM "ExpenseCategoryOption"
			 WHERE "nameKey" = ?
			   AND "deletedAt" IS NOT NULL;`,
			nextKey,
		);

		await prisma.$transaction(async (tx) => {
			await tx.$executeRawUnsafe(
				`UPDATE "ExpenseCategoryOption"
				 SET "name" = ?,
				     "nameKey" = ?,
				     "updatedAt" = CURRENT_TIMESTAMP
				 WHERE id = ?;`,
				nextName,
				nextKey,
				categoryId,
			);
			await tx.$executeRawUnsafe(
				`UPDATE "Expense"
				 SET "category" = ?,
				     "updatedAt" = CURRENT_TIMESTAMP
				 WHERE TRIM(COALESCE("category", '')) = ?;`,
				nextName,
				currentName,
			);
		});

		const rows = await getExpenseCategoryRows(prisma);
		const updated = rows.find((row) => row.id === categoryId) || null;
		if (updated) {
			await logDomainAction(prisma, {
				action: "SETTINGS_CHANGED",
				module: "Expenses",
				entityType: "category",
				entityId: updated.id,
				entityLabel: updated.name,
				oldValue: { name: currentName, nameKey: currentKey },
				newValue: updated,
				details: `Expense category renamed from "${currentName}" to "${updated.name}".`,
			});
		}
		return updated;
	};

	const deleteExpenseCategory = async (prisma, id) => {
		const categoryId = toPositiveInteger(id, "Category id");
		const rows = await getExpenseCategoryRows(prisma);
		const category = rows.find((row) => row.id === categoryId);
		if (!category) {
			throw new Error("Category not found.");
		}
		if (rows.length <= 1) {
			throw new Error("At least one category is required.");
		}
		if (toNumber(category.expenseCount, 0) > 0) {
			throw new Error(
				`Category "${category.name}" is in use by ${category.expenseCount} expense(s). Reassign those expenses before deleting this category.`,
			);
		}
		await prisma.$executeRawUnsafe(
			`UPDATE "ExpenseCategoryOption"
			 SET "deletedAt" = CURRENT_TIMESTAMP,
			     "updatedAt" = CURRENT_TIMESTAMP
			 WHERE id = ?;`,
			categoryId,
		);
		await logDomainAction(prisma, {
			action: "SETTINGS_CHANGED",
			module: "Expenses",
			entityType: "category",
			entityId: categoryId,
			entityLabel: category.name,
			oldValue: category,
			newValue: null,
			details: `Expense category "${category.name}" deleted.`,
			isSuspicious: true,
		});
		return { ok: true };
	};

	return {
		getInventoryCategories,
		createInventoryCategory,
		updateInventoryCategory,
		deleteInventoryCategory,
		getExpenseCategories,
		createExpenseCategory,
		updateExpenseCategory,
		deleteExpenseCategory,
	};
};
