import { normalizeText, toPlain, toPositiveInteger } from "../utils.js";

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

export const createTechnicianService = ({ logDomainAction }) => {
	const getTechnicians = async (prisma, filters = {}) => {
		const search = normalizeText(filters.search);
		const { page, pageSize, skip, take } = toPageInput(filters);
		const where = withNotDeletedWhere(
			search
				? {
						OR: [
							{ name: { contains: search } },
							{ phone: { contains: search } },
							{ specialty: { contains: search } },
						],
					}
				: {},
		);
		const [total, rows] = await Promise.all([
			prisma.technician.count({ where }),
			prisma.technician.findMany({
				where,
				skip,
				take,
				orderBy: sortObject(filters, ["name", "createdAt"], "createdAt"),
			}),
		]);
		return toListResult(rows, total, page, pageSize);
	};

	const createTechnician = async (prisma, payload) => {
		const name = normalizeText(payload.name);
		const phone = normalizeText(payload.phone);
		const specialty = normalizeText(payload.specialty);
		if (!name || !phone || !specialty) {
			throw new Error("Technician name, phone, and specialty are required.");
		}
		const technician = await prisma.technician.create({
			data: {
				name,
				phone,
				specialty,
			},
		});
		await logDomainAction(prisma, {
			action: "USER_CREATED",
			module: "Repairs",
			entityType: "technician",
			entityId: technician.id,
			entityLabel: technician.name,
			newValue: toPlain(technician),
			details: `Technician "${technician.name}" created.`,
		});
		return toPlain(technician);
	};

	const updateTechnician = async (prisma, id, payload) => {
		const technicianId = toPositiveInteger(id, "Technician id");
		const existing = await prisma.technician.findFirst({
			where: {
				id: technicianId,
				deletedAt: null,
			},
		});
		if (!existing) {
			throw new Error("Technician not found.");
		}
		const technician = await prisma.technician.update({
			where: { id: technicianId },
			data: {
				name: payload.name !== undefined ? normalizeText(payload.name) : undefined,
				phone: payload.phone !== undefined ? normalizeText(payload.phone) : undefined,
				specialty: payload.specialty !== undefined ? normalizeText(payload.specialty) : undefined,
			},
		});
		await logDomainAction(prisma, {
			action: "USER_UPDATED",
			module: "Repairs",
			entityType: "technician",
			entityId: technician.id,
			entityLabel: technician.name,
			oldValue: toPlain(existing),
			newValue: toPlain(technician),
			details: `Technician "${technician.name}" updated.`,
		});
		return toPlain(technician);
	};

	const deleteTechnician = async (prisma, id) => {
		const technicianId = toPositiveInteger(id, "Technician id");
		const existing = await prisma.technician.findFirst({
			where: {
				id: technicianId,
				deletedAt: null,
			},
		});
		if (!existing) {
			throw new Error("Technician not found.");
		}
		const technician = await prisma.technician.update({
			where: { id: technicianId },
			data: { deletedAt: new Date() },
		});
		await logDomainAction(prisma, {
			action: "USER_DELETED",
			module: "Repairs",
			entityType: "technician",
			entityId: technician.id,
			entityLabel: technician.name,
			oldValue: toPlain(existing),
			newValue: toPlain(technician),
			details: `Technician "${technician.name}" soft deleted.`,
			isSuspicious: true,
		});
		return { ok: true };
	};

	return {
		getTechnicians,
		createTechnician,
		updateTechnician,
		deleteTechnician,
	};
};
