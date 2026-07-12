import crypto from "node:crypto";
import os from "node:os";
import { AsyncLocalStorage } from "node:async_hooks";
import { endOfDay, format, startOfDay, subDays } from "date-fns";
import { asNullableDate, asNullableText, normalizeText, toNumber, toPlain, toPositiveInteger } from "../utils.js";

const auditContextStore = new AsyncLocalStorage();

export const createAuditService = ({
	systemAuditUserId,
	systemAuditUserName,
	systemAuditUserRole,
	auditHashVersion,
	auditDeletedTag,
	roundMoney,
}) => {
	let machineAuditAddressCache = null;

	const parseJsonOr = (value, fallback) => {
		if (!value) {
			return fallback;
		}
		try {
			return JSON.parse(`${value}`);
		} catch {
			return fallback;
		}
	};

	const toDateRange = (input = {}) => {
		const fromDate = asNullableDate(input.from || input.start || input.dateFrom);
		const toDate = asNullableDate(input.to || input.end || input.dateTo);
		return {
			from: fromDate ? startOfDay(fromDate) : null,
			to: toDate ? endOfDay(toDate) : null,
		};
	};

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

	const getMachineAuditAddress = () => {
		if (machineAuditAddressCache) {
			return machineAuditAddressCache;
		}

		const hostname = normalizeText(os.hostname());
		const interfaces = os.networkInterfaces();
		const addresses = Object.values(interfaces || {})
			.flat()
			.filter(Boolean)
			.filter((entry) => entry.family === "IPv4" && !entry.internal)
			.map((entry) => normalizeText(entry.address))
			.filter(Boolean);
		machineAuditAddressCache = [hostname, ...addresses].filter(Boolean).join(" ");
		return machineAuditAddressCache || hostname || "localhost";
	};

	const runWithAuditContext = (context = {}, callback) => auditContextStore.run(context || {}, callback);

	const getAuditContext = () => auditContextStore.getStore() || {};

	const toSqliteLocalTimestamp = (value = new Date()) =>
		format(value instanceof Date ? value : new Date(value), "yyyy-MM-dd HH:mm:ss");

	const toAuditJsonText = (value) => {
		if (value === undefined) {
			return null;
		}
		try {
			return JSON.stringify(toPlain(value));
		} catch {
			try {
				return JSON.stringify(value ?? null);
			} catch {
				return JSON.stringify({ value: `${value ?? ""}` });
			}
		}
	};

	const parseAuditJsonText = (value) => {
		const parsed = parseJsonOr(value, null);
		if (parsed === null || parsed === undefined) {
			return null;
		}
		return parsed;
	};

	const withFlaggedAuditDetails = (details, isSuspicious = false) => {
		const description = normalizeText(details);
		if (!isSuspicious) {
			return description || null;
		}
		return [auditDeletedTag, description].filter(Boolean).join(" ").trim();
	};

	const isSuspiciousAuditAction = (action) => {
		const actionValue = normalizeText(action).toUpperCase();
		if (!actionValue) {
			return false;
		}
		if (
			actionValue.includes("FAILED") ||
			actionValue.includes("DELETE") ||
			actionValue.includes("CANCELLED") ||
			actionValue.includes("BACKUP_RESTORED") ||
			actionValue.includes("OVERRIDE")
		) {
			return true;
		}
		return false;
	};

	const isSuspiciousAuditEntry = (row) => {
		const detailsText = normalizeText(row?.details);
		if (detailsText.includes(auditDeletedTag)) {
			return true;
		}
		return isSuspiciousAuditAction(row?.action);
	};

	const asAuditUserPayload = (input = {}) => {
		const userId = toNumber(input.userId ?? input.id, systemAuditUserId);
		const userName = normalizeText(input.userName || input.username || input.displayName) || systemAuditUserName;
		const userRole = normalizeText(input.userRole || input.role) || systemAuditUserRole;
		return {
			userId,
			userName,
			userRole,
		};
	};

	const mapAuditLogRow = (row) => {
		const oldValue = parseAuditJsonText(row?.old_value);
		const newValue = parseAuditJsonText(row?.new_value);
		return {
			id: toNumber(row?.id, 0),
			timestamp: row?.timestamp,
			userId: toNumber(row?.user_id, systemAuditUserId),
			userName: row?.user_name || systemAuditUserName,
			userRole: row?.user_role || systemAuditUserRole,
			action: row?.action || "UNKNOWN_ACTION",
			module: row?.module || "SYSTEM",
			entityType: row?.entity_type || null,
			entityId: row?.entity_id == null ? null : toNumber(row?.entity_id, 0),
			entityLabel: row?.entity_label || null,
			oldValue,
			newValue,
			oldValueText: row?.old_value || null,
			newValueText: row?.new_value || null,
			details: row?.details || null,
			ipAddress: row?.ip_address || null,
			sessionId: row?.session_id || null,
			prevHash: row?.prev_hash || null,
			entryHash: row?.entry_hash || null,
			isSuspicious: isSuspiciousAuditEntry(row),
		};
	};

	const resolveAuditUser = (payload = {}) => {
		const context = getAuditContext();
		const contextUser = context?.user || {};
		return asAuditUserPayload({
			id: payload.userId ?? contextUser.id ?? context.actorUserId ?? systemAuditUserId,
			userName:
				payload.userName ??
				contextUser.displayName ??
				contextUser.username ??
				context.actorUsername ??
				systemAuditUserName,
			userRole: payload.userRole ?? contextUser.role ?? context.actorRole ?? systemAuditUserRole,
		});
	};

	const writeAuditLog = async (prisma, payload = {}) => {
		const action = normalizeText(payload.action).toUpperCase();
		const moduleName = normalizeText(payload.module);
		if (!action || !moduleName) {
			return null;
		}

		const now = new Date();
		const timestamp = toSqliteLocalTimestamp(now);
		const context = getAuditContext();
		const auditUser = resolveAuditUser(payload);
		const sessionId = asNullableText(payload.sessionId ?? context.sessionId ?? context.currentSessionId);
		const ipAddress = asNullableText(payload.ipAddress ?? context.ipAddress ?? getMachineAuditAddress());
		const entityType = asNullableText(payload.entityType);
		const entityLabel = asNullableText(payload.entityLabel);
		const entityId = payload.entityId === null || payload.entityId === undefined ? null : toNumber(payload.entityId, 0);
		const oldValue = toAuditJsonText(payload.oldValue);
		const newValue = toAuditJsonText(payload.newValue);
		const details = withFlaggedAuditDetails(payload.details, Boolean(payload.isSuspicious));
		const latestRows = await prisma.$queryRawUnsafe(
			`SELECT "entry_hash" as entry_hash
			 FROM "audit_logs"
			 ORDER BY id DESC
			 LIMIT 1;`,
		);
		const prevHash = asNullableText(latestRows?.[0]?.entry_hash);
		const hashPayload = JSON.stringify({
			timestamp,
			userId: auditUser.userId,
			userName: auditUser.userName,
			userRole: auditUser.userRole,
			action,
			moduleName,
			entityType,
			entityId,
			entityLabel,
			oldValue,
			newValue,
			details,
			ipAddress,
			sessionId,
		});
		const entryHash = crypto
			.createHash("sha256")
			.update(`${auditHashVersion}|${prevHash || ""}|${hashPayload}`)
			.digest("hex");

		await prisma.$executeRawUnsafe(
			`INSERT INTO "audit_logs" (
				"timestamp",
				"user_id",
				"user_name",
				"user_role",
				"action",
				"module",
				"entity_type",
				"entity_id",
				"entity_label",
				"old_value",
				"new_value",
				"details",
				"ip_address",
				"session_id",
				"prev_hash",
				"entry_hash"
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
			timestamp,
			toNumber(auditUser.userId, systemAuditUserId),
			auditUser.userName,
			auditUser.userRole,
			action,
			moduleName,
			entityType,
			entityId,
			entityLabel,
			oldValue,
			newValue,
			details,
			ipAddress,
			sessionId,
			prevHash,
			entryHash,
		);
		return entryHash;
	};

	const safeWriteAuditLog = async (prisma, payload = {}) => {
		try {
			return await writeAuditLog(prisma, payload);
		} catch (error) {
			console.error("Audit log write failed:", error);
			return null;
		}
	};

	const buildAuditWhereClause = (filters = {}) => {
		const { from, to } = toDateRange(filters);
		const clauses = ["1 = 1"];
		const params = [];

		if (from) {
			clauses.push(`datetime("timestamp") >= datetime(?)`);
			params.push(toSqliteLocalTimestamp(from));
		}
		if (to) {
			clauses.push(`datetime("timestamp") <= datetime(?)`);
			params.push(toSqliteLocalTimestamp(to));
		}
		if (filters.userId) {
			clauses.push(`"user_id" = ?`);
			params.push(toPositiveInteger(filters.userId, "User id"));
		}
		if (filters.module) {
			clauses.push(`UPPER("module") = ?`);
			params.push(normalizeText(filters.module).toUpperCase());
		}
		if (filters.action) {
			clauses.push(`UPPER("action") = ?`);
			params.push(normalizeText(filters.action).toUpperCase());
		}

		const search = normalizeText(filters.search).toLowerCase();
		if (search) {
			clauses.push(
				`(
					LOWER(COALESCE("entity_label", '')) LIKE ?
					OR LOWER(COALESCE("details", '')) LIKE ?
					OR LOWER(COALESCE("user_name", '')) LIKE ?
					OR LOWER(COALESCE("action", '')) LIKE ?
				)`,
			);
			params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
		}

		return {
			whereSql: `WHERE ${clauses.join(" AND ")}`,
			params,
		};
	};

	const getAuditLogs = async (prisma, filters = {}) => {
		const { page, pageSize, skip, take } = toPageInput(filters);
		const { whereSql, params } = buildAuditWhereClause(filters);

		const [countRows, rows] = await Promise.all([
			prisma.$queryRawUnsafe(
				`SELECT COUNT(*) AS total
				 FROM "audit_logs"
				 ${whereSql};`,
				...params,
			),
			prisma.$queryRawUnsafe(
				`SELECT *
				 FROM "audit_logs"
				 ${whereSql}
				 ORDER BY id DESC
				 LIMIT ? OFFSET ?;`,
				...params,
				take,
				skip,
			),
		]);
		return toListResult(
			(rows || []).map((row) => mapAuditLogRow(row)),
			toNumber(countRows?.[0]?.total, 0),
			page,
			pageSize,
		);
	};

	const getAuditLogFilters = async (prisma) => {
		const [users, modules, actions] = await Promise.all([
			prisma.$queryRawUnsafe(
				`SELECT "user_id" as userId,
				        MAX("user_name") as userName,
				        MAX("user_role") as userRole
				 FROM "audit_logs"
				 GROUP BY "user_id"
				 ORDER BY userName ASC;`,
			),
			prisma.$queryRawUnsafe(
				`SELECT DISTINCT "module" as value
				 FROM "audit_logs"
				 ORDER BY value ASC;`,
			),
			prisma.$queryRawUnsafe(
				`SELECT DISTINCT "action" as value
				 FROM "audit_logs"
				 ORDER BY value ASC;`,
			),
		]);
		return {
			users: (users || []).map((row) => ({
				userId: toNumber(row.userId, systemAuditUserId),
				userName: row.userName || systemAuditUserName,
				userRole: row.userRole || systemAuditUserRole,
			})),
			modules: (modules || []).map((row) => row.value).filter(Boolean),
			actions: (actions || []).map((row) => row.value).filter(Boolean),
		};
	};

	const getAuditLogSummary = async (prisma) => {
		const now = new Date();
		const todayStart = toSqliteLocalTimestamp(startOfDay(now));
		const tomorrowStart = toSqliteLocalTimestamp(startOfDay(new Date(now.getTime() + 24 * 60 * 60 * 1000)));
		const weekStart = toSqliteLocalTimestamp(subDays(startOfDay(now), 6));
		const [todayRows, weekRows, mostActiveRows, lastLoginRows] = await Promise.all([
			prisma.$queryRawUnsafe(
				`SELECT COUNT(*) AS total
				 FROM "audit_logs"
				 WHERE "timestamp" >= ? AND "timestamp" < ?;`,
				todayStart,
				tomorrowStart,
			),
			prisma.$queryRawUnsafe(
				`SELECT COUNT(*) AS total
				 FROM "audit_logs"
				 WHERE "timestamp" >= ?;`,
				weekStart,
			),
			prisma.$queryRawUnsafe(
				`SELECT "user_id" as userId,
				        "user_name" as userName,
				        COUNT(*) as total
				 FROM "audit_logs"
				 WHERE "timestamp" >= ? AND "timestamp" < ?
				 GROUP BY "user_id", "user_name"
				 ORDER BY total DESC
				 LIMIT 1;`,
				todayStart,
				tomorrowStart,
			),
			prisma.$queryRawUnsafe(
				`SELECT "user_id" as userId,
				        "user_name" as userName,
				        MAX("timestamp") as lastLoginAt
				 FROM "audit_logs"
				 WHERE "action" = 'USER_LOGIN'
				 GROUP BY "user_id", "user_name"
				 ORDER BY userName ASC;`,
			),
		]);

		return {
			totalActionsToday: toNumber(todayRows?.[0]?.total, 0),
			totalActionsWeek: toNumber(weekRows?.[0]?.total, 0),
			mostActiveUserToday: mostActiveRows?.[0]
				? {
						userId: toNumber(mostActiveRows[0].userId, systemAuditUserId),
						userName: mostActiveRows[0].userName || systemAuditUserName,
						totalActions: toNumber(mostActiveRows[0].total, 0),
					}
				: null,
			lastLoginPerUser: (lastLoginRows || []).map((row) => ({
				userId: toNumber(row.userId, systemAuditUserId),
				userName: row.userName || systemAuditUserName,
				lastLoginAt: row.lastLoginAt || null,
			})),
		};
	};

	const getCashierActivityDashboard = async (prisma) => {
		const users = await prisma.appUser.findMany({
			where: {
				role: {
					in: ["ADMIN", "CASHIER", "TECHNICIAN"],
				},
			},
			orderBy: [{ role: "asc" }, { username: "asc" }],
		});
		const earliestDate = toSqliteLocalTimestamp(subDays(startOfDay(new Date()), 45));
		const now = new Date();
		const todayStart = startOfDay(now);
		const weekStart = subDays(todayStart, 6);
		const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
		const [activityRows, detailLogs] = await Promise.all([
			prisma.$queryRawUnsafe(
				`SELECT "user_id" as userId,
				        SUM(CASE WHEN action = 'SALE_COMPLETED' AND "timestamp" >= ? THEN 1 ELSE 0 END) as salesToday,
				        SUM(CASE WHEN action = 'SALE_COMPLETED' AND "timestamp" >= ? THEN 1 ELSE 0 END) as salesWeek,
				        SUM(CASE WHEN action = 'SALE_COMPLETED' AND "timestamp" >= ? THEN 1 ELSE 0 END) as salesMonth,
				        SUM(CASE WHEN action = 'SALE_COMPLETED' THEN COALESCE(json_extract(new_value, '$.finalAmount'), 0) ELSE 0 END) as revenueHandled,
				        SUM(CASE WHEN action = 'SALE_DISCOUNT_APPLIED' THEN 1 ELSE 0 END) as discountCount,
				        SUM(CASE WHEN action = 'SALE_DISCOUNT_APPLIED' THEN COALESCE(json_extract(new_value, '$.discountAmount'), 0) ELSE 0 END) as discountAmount,
				        SUM(CASE WHEN action = 'REFUND_ISSUED' THEN 1 ELSE 0 END) as refundCount,
				        SUM(CASE WHEN action = 'JOB_CREATED' THEN 1 ELSE 0 END) as repairJobsCreated,
				        SUM(CASE WHEN action = 'JOB_COMPLETED' THEN 1 ELSE 0 END) as repairJobsCompleted
				 FROM "audit_logs"
				 WHERE "timestamp" >= ?
				 GROUP BY "user_id";`,
				toSqliteLocalTimestamp(todayStart),
				toSqliteLocalTimestamp(weekStart),
				toSqliteLocalTimestamp(monthStart),
				earliestDate,
			),
			prisma.$queryRawUnsafe(
				`SELECT *
				 FROM "audit_logs"
				 WHERE "timestamp" >= ?
				   AND (
				     action IN ('USER_LOGIN', 'USER_LOGOUT')
				     OR details LIKE ?
				     OR UPPER(action) LIKE '%FAILED%'
				     OR UPPER(action) LIKE '%DELETE%'
				     OR UPPER(action) LIKE '%CANCELLED%'
				     OR UPPER(action) LIKE '%BACKUP_RESTORED%'
				     OR UPPER(action) LIKE '%OVERRIDE%'
				   )
				 ORDER BY id DESC;`,
				earliestDate,
				`%${auditDeletedTag}%`,
			),
		]);
		const parsedLogs = (detailLogs || []).map((row) => mapAuditLogRow(row));
		const activityByUserId = new Map((activityRows || []).map((row) => [toNumber(row.userId), row]));

		const byUserId = new Map();
		for (const user of users || []) {
			const activity = activityByUserId.get(user.id) || {};
			byUserId.set(user.id, {
				userId: user.id,
				username: user.username,
				displayName: user.displayName || null,
				role: user.role,
				salesToday: toNumber(activity.salesToday),
				salesWeek: toNumber(activity.salesWeek),
				salesMonth: toNumber(activity.salesMonth),
				revenueHandled: toNumber(activity.revenueHandled),
				discountCount: toNumber(activity.discountCount),
				discountAmount: toNumber(activity.discountAmount),
				refundCount: toNumber(activity.refundCount),
				repairJobsCreated: toNumber(activity.repairJobsCreated),
				repairJobsCompleted: toNumber(activity.repairJobsCompleted),
				loginLogoutTimes: [],
				suspiciousActions: [],
			});
		}

		for (const log of parsedLogs) {
			const row = byUserId.get(log.userId);
			if (!row) {
				continue;
			}
			if (log.action === "USER_LOGIN" || log.action === "USER_LOGOUT") {
				row.loginLogoutTimes.push({
					action: log.action,
					timestamp: log.timestamp,
				});
			}
			if (log.isSuspicious) {
				row.suspiciousActions.push({
					action: log.action,
					timestamp: log.timestamp,
					details: log.details,
				});
			}
		}

		return {
			rows: [...byUserId.values()].map((row) => ({
				...row,
				revenueHandled: roundMoney(row.revenueHandled),
				discountAmount: roundMoney(row.discountAmount),
			})),
		};
	};

	const getAuditLogsForExport = async (prisma, filters = {}) => {
		const { whereSql, params } = buildAuditWhereClause(filters);
		const rows = await prisma.$queryRawUnsafe(
			`SELECT *
			 FROM "audit_logs"
			 ${whereSql}
			 ORDER BY id DESC;`,
			...params,
		);
		return (rows || []).map((row) => mapAuditLogRow(row));
	};

	return {
		runWithAuditContext,
		getAuditContext,
		toSqliteLocalTimestamp,
		toAuditJsonText,
		resolveAuditUser,
		mapAuditLogRow,
		safeWriteAuditLog,
		logDomainAction: safeWriteAuditLog,
		getAuditLogs,
		getAuditLogFilters,
		getAuditLogSummary,
		getCashierActivityDashboard,
		getAuditLogsForExport,
	};
};
