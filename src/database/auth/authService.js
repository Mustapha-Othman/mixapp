import crypto from "node:crypto";
import { normalizeUsername, toPlain } from "../utils.js";

const sanitizeAuthUser = (user) => {
	if (!user) {
		return null;
	}
	const { passwordHash, failedLoginAttempts, lockedUntil, ...safeUser } = user;
	return toPlain(safeUser);
};

export const createAuthUserHelpers = ({
	hashAlgorithm,
	hashIterations,
	hashBytes,
	systemAuditUserId,
	systemAuditUserName,
	normalizePinText,
}) => {
	const hashUserPassword = (password) => {
		const normalizedPassword = `${password ?? ""}`;
		const salt = crypto.randomBytes(16);
		const derived = crypto.pbkdf2Sync(normalizedPassword, salt, hashIterations, hashBytes, "sha512");
		return `${hashAlgorithm}$${hashIterations}$${salt.toString("hex")}$${derived.toString("hex")}`;
	};

	const verifyUserPassword = (password, storedHash) => {
		const [algo, iterationText, saltHex, hashHex] = `${storedHash ?? ""}`.split("$");
		if (algo !== hashAlgorithm || !iterationText || !saltHex || !hashHex) {
			return false;
		}

		const iterations = Number.parseInt(iterationText, 10);
		if (!Number.isInteger(iterations) || iterations < 1000) {
			return false;
		}

		const expectedHash = Buffer.from(hashHex, "hex");
		const normalizedPassword = normalizePinText(password);
		const derived = crypto.pbkdf2Sync(
			normalizedPassword,
			Buffer.from(saltHex, "hex"),
			iterations,
			expectedHash.length,
			"sha512",
		);
		return derived.length === expectedHash.length && crypto.timingSafeEqual(derived, expectedHash);
	};

	const authenticateAppUser = async (prisma, payload, { logDomainAction }) => {
		const username = normalizeUsername(payload?.username);
		const credential = normalizePinText(payload?.pin ?? payload?.password);
		if (!username) {
			throw new Error("Username is required.");
		}

		const user = await prisma.appUser.findUnique({
			where: { username },
		});
		if (!user?.isActive) {
			await logDomainAction(prisma, {
				action: "USER_LOGIN_FAILED",
				module: "Auth",
				userId: user?.id || systemAuditUserId,
				userName: user?.username || username || systemAuditUserName,
				userRole: user?.role || "UNKNOWN",
				entityType: "app_user",
				entityId: user?.id || null,
				entityLabel: username || null,
				newValue: { username },
				details: "Invalid username or PIN.",
				isSuspicious: true,
			});
			throw new Error("Invalid username or PIN.");
		}

		if (!verifyUserPassword(credential, user.passwordHash)) {
			await logDomainAction(prisma, {
				action: "USER_LOGIN_FAILED",
				module: "Auth",
				userId: user.id,
				userName: user.username,
				userRole: user.role,
				entityType: "app_user",
				entityId: user.id,
				entityLabel: user.username,
				newValue: { username },
				details: "Invalid username or PIN.",
				isSuspicious: true,
			});
			throw new Error("Invalid username or PIN.");
		}

		const nextUser = await prisma.appUser.update({
			where: { id: user.id },
			data: {
				lastLoginAt: new Date(),
				failedLoginAttempts: 0,
				lockedUntil: null,
			},
		});
		await logDomainAction(prisma, {
			action: "USER_LOGIN",
			module: "Auth",
			userId: nextUser.id,
			userName: nextUser.username,
			userRole: nextUser.role,
			entityType: "app_user",
			entityId: nextUser.id,
			entityLabel: nextUser.username,
			oldValue: {
				lastLoginAt: user.lastLoginAt ? new Date(user.lastLoginAt).toISOString() : null,
			},
			newValue: {
				lastLoginAt: nextUser.lastLoginAt ? new Date(nextUser.lastLoginAt).toISOString() : null,
			},
			details: "User logged in successfully.",
		});
		return sanitizeAuthUser(nextUser);
	};

	return {
		sanitizeAuthUser,
		hashUserPassword,
		verifyUserPassword,
		authenticateAppUser,
	};
};
