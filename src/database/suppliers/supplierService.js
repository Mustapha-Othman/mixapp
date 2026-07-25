import { asNullableText, normalizeText, toPlain, toPositiveInteger } from "../utils.js";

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

export const createSupplierService = ({ logDomainAction }) => {
	const findActiveSupplierByName = async (prisma, name, excludeId = null) => {
		const normalizedName = normalizeText(name).toLowerCase();
		const suppliers = await prisma.supplier.findMany({
			where: {
				deletedAt: null,
				...(excludeId ? { id: { not: excludeId } } : {}),
			},
			select: { id: true, name: true },
		});
		return suppliers.find((supplier) => normalizeText(supplier.name).toLowerCase() === normalizedName) || null;
	};

	const getSuppliers = async (prisma, filters = {}) => {
		const search = normalizeText(filters.search);
		const { page, pageSize, skip, take } = toPageInput(filters);
		const where = withNotDeletedWhere(
			search
				? {
						OR: [
							{ name: { contains: search } },
							{ contactPerson: { contains: search } },
							{ phone: { contains: search } },
						],
					}
				: {},
		);

		const [total, rows] = await Promise.all([
			prisma.supplier.count({ where }),
			prisma.supplier.findMany({
				where,
				skip,
				take,
				orderBy: sortObject(filters, ["name", "createdAt"], "createdAt"),
			}),
		]);
		return toListResult(rows, total, page, pageSize);
	};

	const createSupplier = async (prisma, payload) => {
		const name = normalizeText(payload.name);
		const contactPerson = normalizeText(payload.contactPerson);
		const phone = normalizeText(payload.phone);
		if (!name) {
			throw new Error("Supplier name is required.");
		}
		const duplicate = await findActiveSupplierByName(prisma, name);
		if (duplicate) {
			throw new Error("Supplier name already exists.");
		}

		const supplier = await prisma.supplier.create({
			data: {
				name,
				contactPerson,
				phone,
				email: asNullableText(payload.email),
				address: asNullableText(payload.address),
			},
		});
		await logDomainAction(prisma, {
			action: "SUPPLIER_CREATED",
			module: "Suppliers",
			entityType: "supplier",
			entityId: supplier.id,
			entityLabel: supplier.name,
			newValue: toPlain(supplier),
			details: `Supplier "${supplier.name}" created.`,
		});
		return toPlain(supplier);
	};

	const updateSupplier = async (prisma, id, payload) => {
		const supplierId = toPositiveInteger(id, "Supplier id");
		const existing = await prisma.supplier.findFirst({
			where: {
				id: supplierId,
				deletedAt: null,
			},
		});
		if (!existing) {
			throw new Error("Supplier not found.");
		}
		const name = payload.name !== undefined ? normalizeText(payload.name) : undefined;
		if (payload.name !== undefined && !name) {
			throw new Error("Supplier name is required.");
		}
		if (name) {
			const duplicate = await findActiveSupplierByName(prisma, name, supplierId);
			if (duplicate) {
				throw new Error("Supplier name already exists.");
			}
		}
		const supplier = await prisma.supplier.update({
			where: { id: supplierId },
			data: {
				name,
				contactPerson: payload.contactPerson !== undefined ? normalizeText(payload.contactPerson) : undefined,
				phone: payload.phone !== undefined ? normalizeText(payload.phone) : undefined,
				email: payload.email !== undefined ? asNullableText(payload.email) : undefined,
				address: payload.address !== undefined ? asNullableText(payload.address) : undefined,
			},
		});
		await logDomainAction(prisma, {
			action: "SUPPLIER_UPDATED",
			module: "Suppliers",
			entityType: "supplier",
			entityId: supplier.id,
			entityLabel: supplier.name,
			oldValue: toPlain(existing),
			newValue: toPlain(supplier),
			details: `Supplier "${supplier.name}" updated.`,
		});
		return toPlain(supplier);
	};

	const deleteSupplier = async (prisma, id) => {
		const supplierId = toPositiveInteger(id, "Supplier id");
		const existing = await prisma.supplier.findFirst({
			where: {
				id: supplierId,
				deletedAt: null,
			},
		});
		if (!existing) {
			throw new Error("Supplier not found.");
		}
		const supplier = await prisma.supplier.update({
			where: { id: supplierId },
			data: { deletedAt: new Date() },
		});
		await logDomainAction(prisma, {
			action: "SUPPLIER_DELETED",
			module: "Suppliers",
			entityType: "supplier",
			entityId: supplier.id,
			entityLabel: supplier.name,
			oldValue: toPlain(existing),
			newValue: toPlain(supplier),
			details: `Supplier "${supplier.name}" soft deleted.`,
			isSuspicious: true,
		});
		return { ok: true };
	};

	return {
		getSuppliers,
		createSupplier,
		updateSupplier,
		deleteSupplier,
	};
};
