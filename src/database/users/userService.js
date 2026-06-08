import { asNullableText, toPlain, toPositiveInteger } from "../utils.js";

const sanitizeUser = (user) => {
	if (!user) {
		return null;
	}
	const { passwordHash, failedLoginAttempts, lockedUntil, ...safeUser } = user;
	return toPlain(safeUser);
};

const ensureAnotherActiveAdminExists = async (prisma, excludedUserId) => {
	const adminCount = await prisma.appUser.count({
		where: {
			role: "ADMIN",
			isActive: true,
			id: { not: excludedUserId },
		},
	});
	if (adminCount < 1) {
		throw new Error("At least one active admin user is required.");
	}
};

export const createUserService = ({
	userRoles,
	assertValidUsername,
	assertValidAuthPin,
	hashUserPassword,
}) => {
	const isUserRole = (value) => userRoles.includes(value);

	const toUserRole = (value, fallback = "CASHIER") => {
		if (value === undefined || value === null || value === "") {
			return fallback;
		}
		if (!isUserRole(value)) {
			throw new Error("Invalid user role.");
		}
		return value;
	};

	const getUserById = async (prisma, id) => {
		const userId = toPositiveInteger(id, "User id");
		const user = await prisma.appUser.findUnique({
			where: { id: userId },
		});
		return sanitizeUser(user);
	};

	const getUsers = async (prisma) => {
		const users = await prisma.appUser.findMany({
			orderBy: [{ role: "asc" }, { username: "asc" }],
		});
		return users.map((user) => sanitizeUser(user));
	};

	const createUser = async (prisma, payload, { logDomainAction }) => {
		const username = assertValidUsername(payload?.username);
		const hasPinField = Object.hasOwn(payload || {}, "pin");
		const credentialSource = hasPinField ? payload?.pin : payload?.password;
		const password = assertValidAuthPin(credentialSource, "PIN");
		const role = toUserRole(payload?.role, "CASHIER");

		try {
			const created = await prisma.appUser.create({
				data: {
					username,
					passwordHash: hashUserPassword(password),
					displayName: asNullableText(payload?.displayName),
					role,
					isActive: payload?.isActive === undefined ? true : Boolean(payload?.isActive),
				},
			});
			await logDomainAction(prisma, {
				action: "USER_CREATED",
				module: "Auth",
				entityType: "app_user",
				entityId: created.id,
				entityLabel: created.username,
				newValue: sanitizeUser(created),
				details: `User "${created.username}" created.`,
			});
			return sanitizeUser(created);
		} catch (error) {
			if (error?.code === "P2002") {
				throw new Error("Username already exists.");
			}
			throw error;
		}
	};

	const updateUser = async (prisma, id, payload, { logDomainAction }) => {
		const userId = toPositiveInteger(id, "User id");
		const existingUser = await prisma.appUser.findUnique({
			where: { id: userId },
		});
		if (!existingUser) {
			throw new Error("User not found.");
		}

		const hasPasswordField = Object.hasOwn(payload || {}, "password");
		const hasPinField = Object.hasOwn(payload || {}, "pin");
		const hasCredentialUpdate = hasPasswordField || hasPinField;
		const nextRole = payload?.role !== undefined ? toUserRole(payload.role, existingUser.role) : existingUser.role;
		const nextIsActive = payload?.isActive !== undefined ? Boolean(payload.isActive) : existingUser.isActive;

		if (existingUser.role === "ADMIN" && existingUser.isActive && (nextRole !== "ADMIN" || !nextIsActive)) {
			await ensureAnotherActiveAdminExists(prisma, existingUser.id);
		}

		const data = {
			username: payload?.username !== undefined ? assertValidUsername(payload.username) : undefined,
			displayName: payload?.displayName !== undefined ? asNullableText(payload.displayName) : undefined,
			role: payload?.role !== undefined ? nextRole : undefined,
			isActive: payload?.isActive !== undefined ? nextIsActive : undefined,
			passwordHash: hasCredentialUpdate
				? hashUserPassword(
						hasPinField ? assertValidAuthPin(payload?.pin, "PIN") : assertValidAuthPin(payload?.password, "PIN"),
					)
				: undefined,
		};

		try {
			const updated = await prisma.appUser.update({
				where: { id: userId },
				data,
			});
			await logDomainAction(prisma, {
				action: "USER_UPDATED",
				module: "Auth",
				entityType: "app_user",
				entityId: updated.id,
				entityLabel: updated.username,
				oldValue: sanitizeUser(existingUser),
				newValue: sanitizeUser(updated),
				details: `User "${updated.username}" updated.`,
				isSuspicious: existingUser.role !== updated.role || existingUser.isActive !== updated.isActive,
			});
			return sanitizeUser(updated);
		} catch (error) {
			if (error?.code === "P2002") {
				throw new Error("Username already exists.");
			}
			throw error;
		}
	};

	const deleteUser = async (prisma, id, actorUserId, { logDomainAction }) => {
		const userId = toPositiveInteger(id, "User id");
		const user = await prisma.appUser.findUnique({ where: { id: userId } });
		if (!user) {
			throw new Error("User not found.");
		}
		if (actorUserId && user.id === actorUserId) {
			throw new Error("You cannot delete your own account while logged in.");
		}

		if (user.role === "ADMIN" && user.isActive) {
			await ensureAnotherActiveAdminExists(prisma, user.id);
		}

		const updated = await prisma.appUser.update({
			where: { id: user.id },
			data: {
				isActive: false,
			},
		});
		await logDomainAction(prisma, {
			action: "USER_DELETED",
			module: "Auth",
			entityType: "app_user",
			entityId: updated.id,
			entityLabel: updated.username,
			oldValue: sanitizeUser(user),
			newValue: sanitizeUser(updated),
			details: `User "${updated.username}" disabled by admin.`,
			isSuspicious: true,
		});
		return { ok: true };
	};

	return {
		sanitizeUser,
		getUserById,
		getUsers,
		createUser,
		updateUser,
		deleteUser,
	};
};
