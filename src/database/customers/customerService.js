import {
	asNullableText,
	normalizeDigitsToAscii,
	normalizeText,
	toNumber,
	toPlain,
	toPositiveInteger,
} from "../utils.js";

const normalizePhoneComparisonValue = (value) => {
	const normalized = normalizeDigitsToAscii(normalizeText(value));
	const digitsOnly = normalized.replace(/\D+/g, "");
	if (digitsOnly) {
		return digitsOnly;
	}
	return normalized.replace(/\s+/g, "").toLowerCase();
};

const withNotDeletedWhere = (where = {}) => ({
	deletedAt: null,
	...where,
});

const toPageInput = (filters = {}) => {
	const page = Math.max(1, Number.parseInt(`${filters.page ?? 1}`, 10) || 1);
	const pageSize = Math.min(
		100,
		Math.max(1, Number.parseInt(`${filters.pageSize ?? filters.limit ?? 25}`, 10) || 25),
	);
	return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
};

const toListResult = (rows, total, page, pageSize) => ({
	rows: toPlain(rows),
	total,
	page,
	pageSize,
	totalPages: Math.max(1, Math.ceil(total / pageSize)),
});

const sortObject = (filters = {}, allowedSortFields = [], fallbackField = "createdAt") => {
	const sortBy = allowedSortFields.includes(filters.sortBy) ? filters.sortBy : fallbackField;
	const sortOrder = filters.sortOrder === "asc" ? "asc" : "desc";
	return { [sortBy]: sortOrder };
};

export const findExistingCustomerByPhone = async (prisma, phone, { excludeCustomerId = null } = {}) => {
	const normalizedInput = normalizeText(phone);
	const normalizedPhone = normalizePhoneComparisonValue(phone);
	if (!normalizedInput || !normalizedPhone) {
		return null;
	}
	const where = {
		deletedAt: null,
		...(Number.isInteger(excludeCustomerId) && excludeCustomerId > 0 ? { id: { not: excludeCustomerId } } : {}),
	};
	const exactMatch = await prisma.customer.findFirst({
		where: {
			...where,
			phone: normalizedInput,
		},
		select: {
			id: true,
			name: true,
			phone: true,
		},
	});
	if (exactMatch) {
		return exactMatch;
	}
	const candidates = await prisma.customer.findMany({
		where,
		select: {
			id: true,
			name: true,
			phone: true,
		},
	});
	return candidates.find((candidate) => normalizePhoneComparisonValue(candidate.phone) === normalizedPhone) || null;
};

export const assertUniqueCustomerPhone = async (prisma, phone, { excludeCustomerId = null } = {}) => {
	const conflict = await findExistingCustomerByPhone(prisma, phone, {
		excludeCustomerId,
	});
	if (!conflict) {
		return;
	}
	const existingCustomerName = normalizeText(conflict.name) || `Customer #${toNumber(conflict.id, 0)}`;
	const existingCustomerId = toPositiveInteger(conflict.id, "Customer id");
	throw new Error(
		`Phone number "${normalizeText(phone)}" is already used by customer "${existingCustomerName}" (ID: ${existingCustomerId}).`,
	);
};

export const createCustomerService = ({
	defaultWalkInCustomerPhone,
	getOutstandingDebtByCustomerIds,
	getLoyaltyBalancesByCustomerIds,
	logDomainAction,
}) => {
	const isDefaultWalkInCustomer = (customer) =>
		normalizePhoneComparisonValue(customer?.phone) === normalizePhoneComparisonValue(defaultWalkInCustomerPhone);

	const getCustomers = async (prisma, filters = {}) => {
		const search = normalizeText(filters.search);
		const searchAsNumber = Number(search);
		const searchId = Number.isSafeInteger(searchAsNumber) && searchAsNumber > 0 ? searchAsNumber : null;
		const { page, pageSize, skip, take } = toPageInput(filters);
		const where = withNotDeletedWhere(
			search
				? {
						OR: [
							...(searchId ? [{ id: searchId }] : []),
							{ name: { contains: search } },
							{ phone: { contains: search } },
							{ email: { contains: search } },
							{ address: { contains: search } },
						],
					}
				: {},
		);

		const [total, rows] = await Promise.all([
			prisma.customer.count({ where }),
			prisma.customer.findMany({
				where,
				skip,
				take,
				orderBy: sortObject(filters, ["name", "createdAt", "updatedAt"], "createdAt"),
			}),
		]);

		const customerIds = rows.map((row) => row.id);
		const placeholders = customerIds.map(() => "?").join(",");
		const [repairStatsRows, invoiceStatsRows, legacySaleStatsRows] =
			customerIds.length > 0
				? await Promise.all([
						prisma.$queryRawUnsafe(
							`SELECT "customerId" as customerId,
							        COUNT(*) as totalRepairs,
							        MAX("receivedAt") as lastRepairAt
							   FROM "RepairJob"
							  WHERE "deletedAt" IS NULL
							    AND "customerId" IN (${placeholders})
							  GROUP BY "customerId";`,
							...customerIds,
						),
						prisma.$queryRawUnsafe(
							`SELECT "customerId" as customerId,
							        COUNT(*) as totalInvoices,
							        COALESCE(SUM(MIN(MAX(COALESCE("amountPaid", 0), 0), MAX(COALESCE("total", 0), 0))), 0) as totalSpent
							   FROM "Invoice"
							  WHERE "deletedAt" IS NULL
							    AND "status" <> 'VOID'
							    AND "customerId" IN (${placeholders})
							  GROUP BY "customerId";`,
							...customerIds,
						),
						prisma.$queryRawUnsafe(
							`SELECT s."customerId" as customerId,
							        COALESCE(SUM(COALESCE(s."finalAmount", 0)), 0) as totalSpent,
							        MAX(s."paidAt") as lastSaleAt
							   FROM "Sale" s
							   LEFT JOIN "Invoice" i ON i."saleId" = s."id" AND i."deletedAt" IS NULL
							  WHERE s."status" <> 'VOIDED'
							    AND i."id" IS NULL
							    AND s."customerId" IN (${placeholders})
							  GROUP BY s."customerId";`,
							...customerIds,
						),
					])
				: [[], [], []];
		const repairStatsByCustomerId = new Map(
			toPlain(repairStatsRows || []).map((row) => [toNumber(row.customerId), row]),
		);
		const invoiceStatsByCustomerId = new Map(
			toPlain(invoiceStatsRows || []).map((row) => [toNumber(row.customerId), row]),
		);
		const legacySaleStatsByCustomerId = new Map(
			toPlain(legacySaleStatsRows || []).map((row) => [toNumber(row.customerId), row]),
		);

		const mappedRows = rows.map((row) => {
			const repairStats = repairStatsByCustomerId.get(row.id) || {};
			const invoiceStats = invoiceStatsByCustomerId.get(row.id) || {};
			const legacySaleStats = legacySaleStatsByCustomerId.get(row.id) || {};
			const lastVisitCandidates = [repairStats.lastRepairAt, legacySaleStats.lastSaleAt].filter(Boolean);
			const lastVisit = lastVisitCandidates.sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0];
			return {
				...row,
				totalRepairs: toNumber(repairStats.totalRepairs, 0),
				totalInvoices: toNumber(invoiceStats.totalInvoices, 0),
				totalSpent: toNumber(invoiceStats.totalSpent, 0) + toNumber(legacySaleStats.totalSpent, 0),
				lastVisit: lastVisit || null,
			};
		});
		const outstandingDebtByCustomerId = await getOutstandingDebtByCustomerIds(
			prisma,
			mappedRows.map((row) => row.id),
		);
		const loyaltyByCustomerId = await getLoyaltyBalancesByCustomerIds(
			prisma,
			mappedRows.map((row) => row.id),
		);
		const rowsWithLoyalty = mappedRows.map((row) => ({
			...row,
			outstandingDebit: outstandingDebtByCustomerId.get(row.id) || 0,
			loyaltyPoints: loyaltyByCustomerId.get(row.id) || 0,
		}));
		const computedSorters = {
			lastVisit: (row) => (row.lastVisit ? new Date(row.lastVisit).getTime() : 0),
			totalSpent: (row) => toNumber(row.totalSpent, 0),
			outstandingDebit: (row) => toNumber(row.outstandingDebit, 0),
			totalInvoices: (row) => toNumber(row.totalInvoices, 0),
			totalRepairs: (row) => toNumber(row.totalRepairs, 0),
		};
		if (computedSorters[filters.sortBy]) {
			const direction = filters.sortOrder === "asc" ? 1 : -1;
			rowsWithLoyalty.sort(
				(a, b) => (computedSorters[filters.sortBy](a) - computedSorters[filters.sortBy](b)) * direction,
			);
		}

		return toListResult(rowsWithLoyalty, total, page, pageSize);
	};

	const getCustomerById = async (prisma, id) => {
		const customerId = toPositiveInteger(id, "Customer id");
		const customer = await prisma.customer.findFirst({
			where: {
				id: customerId,
				deletedAt: null,
			},
			include: {
				repairs: {
					where: {
						deletedAt: null,
					},
					include: {
						assignedTechnician: true,
						invoice: true,
					},
					orderBy: {
						receivedAt: "desc",
					},
				},
				sales: {
					include: {
						items: {
							include: {
								inventoryItem: true,
							},
						},
						invoice: true,
					},
					orderBy: {
						paidAt: "desc",
					},
				},
				invoices: {
					where: {
						deletedAt: null,
						status: {
							not: "VOID",
						},
					},
					select: {
						id: true,
						total: true,
						amountPaid: true,
					},
				},
			},
		});

		if (!customer) {
			throw new Error("Customer not found.");
		}

		const totalSpentFromInvoices = customer.invoices.reduce(
			(sum, invoice) =>
				sum + Math.min(Math.max(0, toNumber(invoice.amountPaid, 0)), Math.max(0, toNumber(invoice.total, 0))),
			0,
		);
		const totalSpentFromLegacySales = customer.sales.reduce(
			(sum, sale) => (sale.status !== "VOIDED" && !sale.invoice?.id ? sum + toNumber(sale.finalAmount, 0) : sum),
			0,
		);
		const totalSpent = totalSpentFromInvoices + totalSpentFromLegacySales;
		const lastVisit = customer.sales
			.map((sale) => sale.paidAt)
			.concat(customer.repairs.map((repair) => repair.receivedAt))
			.filter(Boolean)
			.sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0];
		const loyaltyByCustomerId = await getLoyaltyBalancesByCustomerIds(prisma, [customer.id]);
		const outstandingDebtByCustomerId = await getOutstandingDebtByCustomerIds(prisma, [customer.id]);

		return toPlain({
			...customer,
			totalRepairs: customer.repairs.length,
			totalInvoices: customer.invoices.length,
			totalSpent,
			lastVisit: lastVisit || null,
			outstandingDebit: outstandingDebtByCustomerId.get(customer.id) || 0,
			loyaltyPoints: loyaltyByCustomerId.get(customer.id) || 0,
		});
	};

	const createCustomer = async (prisma, payload) => {
		const name = normalizeText(payload.name);
		const phone = normalizeText(payload.phone);
		if (!name) {
			throw new Error("Customer name is required.");
		}
		if (!phone) {
			throw new Error("Customer phone is required.");
		}
		await assertUniqueCustomerPhone(prisma, phone);

		const customer = await prisma.customer.create({
			data: {
				name,
				phone,
				whatsappOptIn: payload.whatsappOptIn === undefined ? false : Boolean(payload.whatsappOptIn),
				whatsappNumber: asNullableText(payload.whatsappNumber),
				email: asNullableText(payload.email),
				address: asNullableText(payload.address),
			},
		});
		await logDomainAction(prisma, {
			action: "CUSTOMER_CREATED",
			module: "Customers",
			entityType: "customer",
			entityId: customer.id,
			entityLabel: customer.name,
			newValue: toPlain(customer),
			details: `Customer "${customer.name}" created.`,
		});
		return toPlain(customer);
	};

	const updateCustomer = async (prisma, id, payload) => {
		const customerId = toPositiveInteger(id, "Customer id");
		const existing = await prisma.customer.findFirst({
			where: {
				id: customerId,
				deletedAt: null,
			},
		});
		if (!existing) {
			throw new Error("Customer not found.");
		}
		if (isDefaultWalkInCustomer(existing)) {
			throw new Error("Default walk-in customer cannot be modified.");
		}
		const data = {};
		if (payload.name !== undefined) {
			const name = normalizeText(payload.name);
			if (!name) {
				throw new Error("Customer name cannot be empty.");
			}
			data.name = name;
		}
		if (payload.phone !== undefined) {
			const phone = normalizeText(payload.phone);
			if (!phone) {
				throw new Error("Customer phone cannot be empty.");
			}
			const existingPhoneNormalized = normalizePhoneComparisonValue(existing.phone);
			const nextPhoneNormalized = normalizePhoneComparisonValue(phone);
			if (nextPhoneNormalized !== existingPhoneNormalized) {
				await assertUniqueCustomerPhone(prisma, phone, {
					excludeCustomerId: customerId,
				});
			}
			data.phone = phone;
		}
		if (payload.whatsappOptIn !== undefined) {
			data.whatsappOptIn = Boolean(payload.whatsappOptIn);
		}
		if (payload.whatsappNumber !== undefined) {
			data.whatsappNumber = asNullableText(payload.whatsappNumber);
		}
		if (payload.email !== undefined) {
			data.email = asNullableText(payload.email);
		}
		if (payload.address !== undefined) {
			data.address = asNullableText(payload.address);
		}

		if (Object.keys(data).length < 1) {
			throw new Error("No customer fields were provided for update.");
		}

		const customer = await prisma.customer.update({
			where: { id: customerId },
			data,
		});
		await logDomainAction(prisma, {
			action: "CUSTOMER_UPDATED",
			module: "Customers",
			entityType: "customer",
			entityId: customer.id,
			entityLabel: customer.name,
			oldValue: toPlain(existing),
			newValue: toPlain(customer),
			details: `Customer "${customer.name}" updated.`,
		});
		return toPlain(customer);
	};

	const deleteCustomer = async (prisma, id) => {
		const customerId = toPositiveInteger(id, "Customer id");
		const existing = await prisma.customer.findFirst({
			where: {
				id: customerId,
				deletedAt: null,
			},
		});
		if (!existing) {
			throw new Error("Customer not found.");
		}
		if (isDefaultWalkInCustomer(existing)) {
			throw new Error("Default walk-in customer cannot be deleted.");
		}
		const [repairCount, invoiceCount] = await Promise.all([
			prisma.repairJob.count({
				where: {
					customerId,
					deletedAt: null,
				},
			}),
			prisma.invoice.count({
				where: {
					customerId,
					deletedAt: null,
				},
			}),
		]);
		if (repairCount > 0 || invoiceCount > 0) {
			throw new Error(
				"Cannot delete customer with linked repair jobs or invoices. Delete linked repairs and invoices first.",
			);
		}
		const customer = await prisma.customer.update({
			where: { id: customerId },
			data: { deletedAt: new Date() },
		});
		await logDomainAction(prisma, {
			action: "CUSTOMER_DELETED",
			module: "Customers",
			entityType: "customer",
			entityId: customer.id,
			entityLabel: customer.name,
			oldValue: toPlain(existing),
			newValue: toPlain(customer),
			details: `Customer "${customer.name}" soft deleted.`,
			isSuspicious: true,
		});
		return { ok: true };
	};

	return {
		normalizePhoneComparisonValue,
		isDefaultWalkInCustomer,
		getCustomers,
		getCustomerById,
		createCustomer,
		updateCustomer,
		deleteCustomer,
	};
};
