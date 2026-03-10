import { memo, useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import {
	CartesianGrid,
	Line,
	LineChart,
	ResponsiveContainer,
	Tooltip,
	XAxis,
	YAxis,
} from "recharts";
import { useShallow } from "zustand/react/shallow";
import Modal from "../components/Modal";
import Pager from "../components/Pager";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useOperationsStore } from "../stores/operationsStore";
import type {
	ApiListResult,
	AuditLogEntry,
	AuditLogSummary,
	CashierActivityRow,
	UserRole,
} from "../../types/database";

const cx = (...classes: Array<string | false | null | undefined>) =>
	classes.filter(Boolean).join(" ");

const emptyAuditResult = (): ApiListResult<AuditLogEntry> => ({
	rows: [],
	total: 0,
	page: 1,
	pageSize: 25,
	totalPages: 1,
});

const toDisplayDate = (value: string | null | undefined) => {
	if (!value) {
		return "-";
	}
	const date = new Date(`${value}`.replace(" ", "T"));
	if (Number.isNaN(date.getTime())) {
		return value;
	}
	return format(date, "yyyy-MM-dd HH:mm:ss");
};

const stringifyValue = (value: unknown) => {
	if (value === null || value === undefined) {
		return "";
	}
	if (typeof value === "string") {
		return value;
	}
	if (
		typeof value === "number" ||
		typeof value === "boolean" ||
		typeof value === "bigint"
	) {
		return `${value}`;
	}
	try {
		return JSON.stringify(value);
	} catch {
		return `${value}`;
	}
};

const flattenValue = (
	value: unknown,
	prefix = "",
	output: Map<string, string> = new Map(),
): Map<string, string> => {
	if (Array.isArray(value)) {
		if (value.length < 1) {
			output.set(prefix || "value", "[]");
			return output;
		}
		value.forEach((entry, index) => {
			const nextPrefix = prefix ? `${prefix}[${index}]` : `[${index}]`;
			flattenValue(entry, nextPrefix, output);
		});
		return output;
	}
	if (value && typeof value === "object") {
		const entries = Object.entries(value as Record<string, unknown>);
		if (entries.length < 1) {
			output.set(prefix || "value", "{}");
			return output;
		}
		entries.forEach(([key, nested]) => {
			const nextPrefix = prefix ? `${prefix}.${key}` : key;
			flattenValue(nested, nextPrefix, output);
		});
		return output;
	}
	output.set(prefix || "value", stringifyValue(value));
	return output;
};

const buildDiffRows = (entry: AuditLogEntry | null) => {
	if (!entry) {
		return [];
	}
	const oldMap = flattenValue(entry.oldValue || {});
	const newMap = flattenValue(entry.newValue || {});
	const keys = [...new Set([...oldMap.keys(), ...newMap.keys()])].sort((a, b) =>
		a.localeCompare(b),
	);
	return keys.map((key) => {
		const oldText = oldMap.get(key) || "";
		const newText = newMap.get(key) || "";
		const changeType =
			oldText && !newText
				? "removed"
				: !oldText && newText
					? "added"
					: oldText !== newText
						? "changed"
						: "same";
		return { key, oldText, newText, changeType };
	});
};

const getActionBadgeColor = (action: string, isSuspicious: boolean) => {
	if (isSuspicious) {
		return "bg-[#ef4444]/20 text-[#f87171]";
	}
	const value = `${action || ""}`.toUpperCase();
	if (value.startsWith("USER_") || value.startsWith("SESSION_")) {
		return "bg-[#a855f7]/20 text-[#d8b4fe]";
	}
	if (
		value.includes("DELETED") ||
		value.includes("CANCELLED") ||
		value.includes("FAILED") ||
		value.includes("LOCKED") ||
		value.includes("REFUND")
	) {
		return "bg-[#ef4444]/20 text-[#f87171]";
	}
	if (
		value.includes("VIEWED") ||
		value.includes("PRINTED") ||
		value.includes("EXPORTED") ||
		value.includes("PDF")
	) {
		return "bg-[#3b82f6]/20 text-[#93c5fd]";
	}
	if (
		value.includes("CREATED") ||
		value.includes("COMPLETED") ||
		value.includes("RECEIVED") ||
		value.includes("ADDED")
	) {
		return "bg-[#22c55e]/20 text-[#86efac]";
	}
	return "bg-[#f59e0b]/20 text-[#fcd34d]";
};

const isScalarValue = (value: unknown) =>
	value === null ||
	value === undefined ||
	typeof value === "string" ||
	typeof value === "number" ||
	typeof value === "boolean";

const collectScalarSummary = (
	value: unknown,
	prefix = "",
	output: Array<{ key: string; value: string }> = [],
) => {
	if (output.length > 40) {
		return output;
	}
	if (isScalarValue(value)) {
		if (prefix) {
			output.push({ key: prefix, value: stringifyValue(value) });
		}
		return output;
	}
	if (Array.isArray(value)) {
		return output;
	}
	if (value && typeof value === "object") {
		for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
			if (Array.isArray(nested)) {
				continue;
			}
			const nextPrefix = prefix ? `${prefix}.${key}` : key;
			collectScalarSummary(nested, nextPrefix, output);
		}
	}
	return output;
};

const collectTableSections = (
	value: unknown,
	prefix = "",
	output: Array<{ key: string; rows: Array<Record<string, unknown>> }> = [],
) => {
	if (Array.isArray(value)) {
		const rows = value.filter(
			(row) => row && typeof row === "object" && !Array.isArray(row),
		) as Array<Record<string, unknown>>;
		if (rows.length > 0) {
			output.push({ key: prefix || "rows", rows });
		}
		return output;
	}
	if (value && typeof value === "object") {
		for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
			const nextPrefix = prefix ? `${prefix}.${key}` : key;
			collectTableSections(nested, nextPrefix, output);
		}
	}
	return output;
};

type FinancialTabKey =
	| "daily-sales-summary"
	| "weekly-report"
	| "monthly-profit-loss"
	| "income-statement"
	| "cash-flow"
	| "sales-detail"
	| "product-performance"
	| "repair-jobs-financial"
	| "tax-report"
	| "inventory-valuation"
	| "expense-report"
	| "supplier-purchasing"
	| "customer-revenue"
	| "cashier-shift"
	| "yearly-summary";

type ReportTabKey = FinancialTabKey | "audit-log" | "cashier-activity";

const TAB_DEFS: Array<{ key: FinancialTabKey; label: string; roles: UserRole[] }> = [
	{ key: "daily-sales-summary", label: "Daily Summary", roles: ["ADMIN", "CASHIER"] },
	{ key: "weekly-report", label: "Weekly", roles: ["ADMIN"] },
	{ key: "monthly-profit-loss", label: "Monthly P&L", roles: ["ADMIN"] },
	{ key: "income-statement", label: "Income Statement", roles: ["ADMIN"] },
	{ key: "cash-flow", label: "Cash Flow", roles: ["ADMIN"] },
	{ key: "sales-detail", label: "Sales Ledger", roles: ["ADMIN"] },
	{ key: "product-performance", label: "Product Performance", roles: ["ADMIN"] },
	{ key: "repair-jobs-financial", label: "Repairs Financial", roles: ["ADMIN", "TECHNICIAN"] },
	{ key: "tax-report", label: "Tax", roles: ["ADMIN"] },
	{ key: "inventory-valuation", label: "Inventory Valuation", roles: ["ADMIN"] },
	{ key: "expense-report", label: "Expenses", roles: ["ADMIN"] },
	{ key: "supplier-purchasing", label: "Supplier Purchasing", roles: ["ADMIN"] },
	{ key: "customer-revenue", label: "Customer Revenue", roles: ["ADMIN"] },
	{ key: "cashier-shift", label: "Cashier Shift", roles: ["ADMIN", "CASHIER"] },
	{ key: "yearly-summary", label: "Yearly Summary", roles: ["ADMIN"] },
];

function ReportsPage() {
	const { setReportRange, reportRange, setReportTab, reportTab, reportData } =
		useOperationsStore(
			useShallow((state) => ({
				setReportRange: state.setReportRange,
				reportRange: state.reportRange,
				setReportTab: state.setReportTab,
				reportTab: state.reportTab,
				reportData: state.reportData,
			})),
		);

	const { exportReport, toNumber, api, t, currentUser, money } = useAppActionsStore(
		useShallow((state) => ({
			exportReport: state.actions.exportReport,
			toNumber: state.actions.toNumber,
			api: state.actions.api,
			t: state.actions.t,
			currentUser: state.actions.currentUser,
			money: state.actions.money,
		})),
	);

	const [auditFilters, setAuditFilters] = useState({
		from: reportRange.from,
		to: reportRange.to,
		userId: "",
		module: "",
		action: "",
		search: "",
		page: 1,
		pageSize: 25,
	});
	const [auditResult, setAuditResult] = useState<ApiListResult<AuditLogEntry>>(
		emptyAuditResult,
	);
	const [auditSummary, setAuditSummary] = useState<AuditLogSummary | null>(null);
	const [auditOptions, setAuditOptions] = useState<{
		users: Array<{ userId: number; userName: string; userRole: string }>;
		modules: string[];
		actions: string[];
	}>({ users: [], modules: [], actions: [] });
	const [selectedAuditLog, setSelectedAuditLog] = useState<AuditLogEntry | null>(
		null,
	);
	const [cashierRows, setCashierRows] = useState<CashierActivityRow[]>([]);
	const [cashierLoading, setCashierLoading] = useState(false);

	const role = (currentUser?.role || "CASHIER") as UserRole;
	const visibleFinancialTabs = TAB_DEFS.filter((tab) => tab.roles.includes(role));

	useEffect(() => {
		if (reportTab !== "audit-log" || !api?.audit?.getLogs) {
			return;
		}
		let cancelled = false;
		const load = async () => {
			const [logs, summary, options] = await Promise.all([
				api.audit.getLogs(auditFilters),
				api.audit.getSummary(),
				api.audit.getFilters(),
			]);
			if (cancelled) {
				return;
			}
			setAuditResult(logs);
			setAuditSummary(summary);
			setAuditOptions(options);
		};
		void load();
		return () => {
			cancelled = true;
		};
	}, [
		auditFilters.action,
		auditFilters.from,
		auditFilters.module,
		auditFilters.page,
		auditFilters.pageSize,
		auditFilters.search,
		auditFilters.to,
		auditFilters.userId,
		api,
		reportTab,
	]);

	useEffect(() => {
		if (reportTab !== "cashier-activity" || !api?.audit?.getCashierActivity) {
			return;
		}
		let cancelled = false;
		setCashierLoading(true);
		void api.audit
			.getCashierActivity()
			.then((payload: { rows: CashierActivityRow[] }) => {
				if (!cancelled) {
					setCashierRows(payload.rows || []);
				}
			})
			.finally(() => {
				if (!cancelled) {
					setCashierLoading(false);
				}
			});
		return () => {
			cancelled = true;
		};
	}, [api, reportTab]);

	const auditDiffRows = useMemo(
		() => buildDiffRows(selectedAuditLog),
		[selectedAuditLog],
	);

	const summaryItems = useMemo(
		() => collectScalarSummary(reportData).slice(0, 18),
		[reportData],
	);
	const tableSections = useMemo(
		() => collectTableSections(reportData).slice(0, 6),
		[reportData],
	);

	const primaryChartSection = tableSections.find((section) => {
		const sample = section.rows[0];
		if (!sample) {
			return false;
		}
		const keys = Object.keys(sample);
		return (
			(keys.includes("day") && keys.includes("thisMonth")) ||
			(keys.includes("day") && keys.includes("revenue")) ||
			(keys.includes("month") && keys.includes("revenue"))
		);
	});

	const activeTabList: Array<{ key: ReportTabKey; label: string }> = [
		...visibleFinancialTabs.map((tab) => ({ key: tab.key as ReportTabKey, label: tab.label })),
		...(role === "ADMIN"
			? [
					{ key: "audit-log" as ReportTabKey, label: "Activity Log" },
					{ key: "cashier-activity" as ReportTabKey, label: "Cashier Activity" },
			  ]
			: []),
	];

	useEffect(() => {
		if (activeTabList.some((tab) => tab.key === (reportTab as ReportTabKey))) {
			return;
		}
		if (activeTabList.length > 0) {
			setReportTab(activeTabList[0].key as any);
		}
	}, [activeTabList, reportTab, setReportTab]);

	return (
		<div className="space-y-4 animate-page">
			<div className="flex flex-wrap items-center gap-2">
				{[
					{ key: "today", label: "Today" },
					{ key: "week", label: "This Week" },
					{ key: "month", label: "This Month" },
					{ key: "year", label: "This Year" },
				].map((preset) => (
					<button
						key={preset.key}
						type="button"
						onClick={() => {
							const now = new Date();
							let nextFrom = format(now, "yyyy-MM-dd");
							let nextTo = format(now, "yyyy-MM-dd");
							if (preset.key === "week") {
								const start = new Date(now);
								start.setDate(now.getDate() - 6);
								nextFrom = format(start, "yyyy-MM-dd");
								nextTo = format(new Date(), "yyyy-MM-dd");
							}
							if (preset.key === "month") {
								nextFrom = format(
									new Date(new Date().getFullYear(), new Date().getMonth(), 1),
									"yyyy-MM-dd",
								);
								nextTo = format(new Date(), "yyyy-MM-dd");
							}
							if (preset.key === "year") {
								nextFrom = format(
									new Date(new Date().getFullYear(), 0, 1),
									"yyyy-MM-dd",
								);
								nextTo = format(new Date(), "yyyy-MM-dd");
							}
							if (reportTab === "audit-log") {
								setAuditFilters((prev) => ({
									...prev,
									from: nextFrom,
									to: nextTo,
									page: 1,
								}));
							} else {
								setReportRange({ from: nextFrom, to: nextTo });
							}
						}}
						className="rounded-md border border-[#2a2a35] px-2 py-1 text-xs"
					>
						{preset.label}
					</button>
				))}
				{reportTab !== "audit-log" ? (
					<>
						<input
							type="date"
							value={reportRange.from}
							onChange={(event) =>
								setReportRange((prev: any) => ({ ...prev, from: event.target.value }))
							}
							className="rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1 text-xs"
						/>
						<input
							type="date"
							value={reportRange.to}
							onChange={(event) =>
								setReportRange((prev: any) => ({ ...prev, to: event.target.value }))
							}
							className="rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1 text-xs"
						/>
					</>
				) : null}
				<div className="ml-auto flex gap-2">
					{reportTab === "audit-log" ? (
						<button
							type="button"
							onClick={() => void api?.audit?.exportCsv?.(auditFilters)}
							className="rounded-md border border-[#2a2a35] px-3 py-1 text-xs"
						>
							Export CSV
						</button>
					) : reportTab === "cashier-activity" ? null : (
						<>
							<button
								type="button"
								onClick={() => exportReport("pdf")}
								className="rounded-md border border-[#2a2a35] px-3 py-1 text-xs"
							>
								Export PDF
							</button>
							<button
								type="button"
								onClick={() => exportReport("csv")}
								className="rounded-md border border-[#2a2a35] px-3 py-1 text-xs"
							>
								Export CSV
							</button>
						</>
					)}
				</div>
			</div>

			<div className="flex flex-wrap gap-2">
				{activeTabList.map((tab) => (
					<button
						key={tab.key}
						type="button"
						onClick={() => setReportTab(tab.key as any)}
						className={cx(
							"rounded-md px-3 py-1 text-xs",
							reportTab === tab.key
								? "bg-[#6366f1] text-white"
								: "border border-[#2a2a35]",
						)}
					>
						{tab.label}
					</button>
				))}
			</div>

			<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
				{reportTab === "audit-log" ? (
					<div className="space-y-3 text-xs">
						<div className="grid grid-cols-1 gap-3 md:grid-cols-4">
							<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3">
								<p className="text-[#9ca3af]">Actions Today</p>
								<p className="text-lg font-semibold text-[#f1f1f3]">
									{auditSummary?.totalActionsToday ?? 0}
								</p>
							</div>
							<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3">
								<p className="text-[#9ca3af]">Actions This Week</p>
								<p className="text-lg font-semibold text-[#f1f1f3]">
									{auditSummary?.totalActionsWeek ?? 0}
								</p>
							</div>
							<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3 md:col-span-2">
								<p className="text-[#9ca3af]">Most Active User Today</p>
								<p className="text-lg font-semibold text-[#f1f1f3]">
									{auditSummary?.mostActiveUserToday?.userName || "-"}
								</p>
								<p className="text-[#9ca3af]">
									{auditSummary?.mostActiveUserToday?.totalActions || 0} actions
								</p>
							</div>
						</div>
						<div className="grid grid-cols-1 gap-2 md:grid-cols-6">
							<input
								type="date"
								value={auditFilters.from}
								onChange={(event) =>
									setAuditFilters((prev) => ({
										...prev,
										from: event.target.value,
										page: 1,
									}))
								}
								className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
							/>
							<input
								type="date"
								value={auditFilters.to}
								onChange={(event) =>
									setAuditFilters((prev) => ({
										...prev,
										to: event.target.value,
										page: 1,
									}))
								}
								className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
							/>
							<select
								value={auditFilters.userId}
								onChange={(event) =>
									setAuditFilters((prev) => ({
										...prev,
										userId: event.target.value,
										page: 1,
									}))
								}
								className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
							>
								<option value="">All Users</option>
								{auditOptions.users.map((user) => (
									<option key={user.userId} value={user.userId}>
										{user.userName} ({user.userRole})
									</option>
								))}
							</select>
							<select
								value={auditFilters.module}
								onChange={(event) =>
									setAuditFilters((prev) => ({
										...prev,
										module: event.target.value,
										page: 1,
									}))
								}
								className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
							>
								<option value="">All Modules</option>
								{auditOptions.modules.map((moduleName) => (
									<option key={moduleName} value={moduleName}>
										{moduleName}
									</option>
								))}
							</select>
							<select
								value={auditFilters.action}
								onChange={(event) =>
									setAuditFilters((prev) => ({
										...prev,
										action: event.target.value,
										page: 1,
									}))
								}
								className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
							>
								<option value="">All Actions</option>
								{auditOptions.actions.map((action) => (
									<option key={action} value={action}>
										{action}
									</option>
								))}
							</select>
							<input
								type="text"
								value={auditFilters.search}
								onChange={(event) =>
									setAuditFilters((prev) => ({
										...prev,
										search: event.target.value,
										page: 1,
									}))
								}
								placeholder="Search entity or details"
								className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
							/>
						</div>
						<div className="overflow-auto rounded border border-[#2a2a35]">
							<table className="min-w-full text-left text-xs">
								<thead className="bg-[#0f0f10] text-[#9ca3af]">
									<tr>
										<th className="px-3 py-2">Timestamp</th>
										<th className="px-3 py-2">User</th>
										<th className="px-3 py-2">Role</th>
										<th className="px-3 py-2">Module</th>
										<th className="px-3 py-2">Action</th>
										<th className="px-3 py-2">Description</th>
										<th className="px-3 py-2">Entity</th>
									</tr>
								</thead>
								<tbody>
									{auditResult.rows.map((entry) => (
										<tr
											key={entry.id}
											onClick={() => setSelectedAuditLog(entry)}
											className="cursor-pointer border-t border-[#2a2a35] hover:bg-[#11131b]"
										>
											<td className="px-3 py-2">{toDisplayDate(entry.timestamp)}</td>
											<td className="px-3 py-2">{entry.userName}</td>
											<td className="px-3 py-2">{entry.userRole}</td>
											<td className="px-3 py-2">{entry.module}</td>
											<td className="px-3 py-2">
												<span
													className={cx(
														"rounded-full px-2 py-1 text-[11px] font-medium",
														getActionBadgeColor(entry.action, entry.isSuspicious),
													)}
												>
													{entry.action}
												</span>
											</td>
											<td className="px-3 py-2">{entry.details || "-"}</td>
											<td className="px-3 py-2">
												{entry.entityLabel ||
													`${entry.entityType || "-"}${entry.entityId ? ` #${entry.entityId}` : ""}`}
											</td>
										</tr>
									))}
									{auditResult.rows.length < 1 ? (
										<tr>
											<td colSpan={7} className="px-3 py-6 text-center text-[#9ca3af]">
												No activity found for selected filters.
											</td>
										</tr>
									) : null}
								</tbody>
							</table>
						</div>
						<Pager
							page={auditResult.page}
							totalPages={auditResult.totalPages}
							onPageChange={(nextPage) =>
								setAuditFilters((prev) => ({ ...prev, page: nextPage }))
							}
						/>
					</div>
				) : reportTab === "cashier-activity" ? (
					<div className="space-y-3 text-xs">
						{cashierLoading ? (
							<p className="text-[#9ca3af]">Loading activity metrics...</p>
						) : null}
						<div className="space-y-2">
							{cashierRows.map((row) => (
								<div key={row.userId} className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3">
									<div className="flex flex-wrap items-center gap-2">
										<p className="text-sm font-semibold text-[#f1f1f3]">
											{row.displayName || row.username}
										</p>
										<span className="rounded bg-[#2a2a35] px-2 py-0.5 text-[11px]">
											{row.role}
										</span>
									</div>
									<div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-4">
										<div className="rounded border border-[#2a2a35] bg-[#11131b] p-2">
											Sales: {row.salesToday} today • {row.salesWeek} week • {row.salesMonth} month
										</div>
										<div className="rounded border border-[#2a2a35] bg-[#11131b] p-2">
											Revenue: {money(toNumber(row.revenueHandled, 0))}
										</div>
										<div className="rounded border border-[#2a2a35] bg-[#11131b] p-2">
											Discounts: {row.discountCount} • {money(toNumber(row.discountAmount, 0))}
										</div>
										<div className="rounded border border-[#2a2a35] bg-[#11131b] p-2">
											Refunds: {row.refundCount}
										</div>
									</div>
									<div className="mt-2 text-[#9ca3af]">
										Repairs: {row.repairJobsCreated} created • {row.repairJobsCompleted} completed
									</div>
									<div className="mt-2 text-[#9ca3af]">
										Login/Logout: {row.loginLogoutTimes
											.slice(0, 4)
											.map((entry) => `${entry.action} ${toDisplayDate(entry.timestamp)}`)
											.join(" • ") || "-"}
									</div>
								</div>
							))}
							{!cashierLoading && cashierRows.length < 1 ? (
								<p className="text-[#9ca3af]">No cashier activity records yet.</p>
							) : null}
						</div>
					</div>
				) : (
					<div className="space-y-4 text-xs">
						{summaryItems.length > 0 ? (
							<div className="grid grid-cols-1 gap-3 md:grid-cols-3 xl:grid-cols-4">
								{summaryItems.map((item) => (
									<div key={item.key} className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3">
										<p className="text-[#9ca3af]">{item.key}</p>
										<p className="mt-1 text-sm font-semibold text-[#f1f1f3]">{item.value}</p>
									</div>
								))}
							</div>
						) : (
							<p className="text-[#9ca3af]">No summary data for this report yet.</p>
						)}

						{primaryChartSection ? (
							<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3">
								<p className="mb-2 text-[#f1f1f3]">Trend</p>
								<div className="h-72">
									<ResponsiveContainer width="100%" height="100%">
										<LineChart data={primaryChartSection.rows.slice(0, 120) as any[]}>
											<CartesianGrid strokeDasharray="3 3" stroke="#2a2a35" />
											<XAxis
												dataKey={
													Object.keys(primaryChartSection.rows[0]).includes("day")
														? "day"
														: "month"
												}
												tick={{ fill: "#9ca3af", fontSize: 11 }}
											/>
											<YAxis tick={{ fill: "#9ca3af", fontSize: 11 }} />
											<Tooltip />
											{Object.keys(primaryChartSection.rows[0])
												.filter((key) =>
													["thisMonth", "lastMonth", "revenue", "profit", "amount"].includes(key),
												)
												.slice(0, 2)
												.map((key, index) => (
													<Line
														key={key}
														type="monotone"
														dataKey={key}
														stroke={index === 0 ? "#6366f1" : "#22c55e"}
														strokeWidth={2}
													/>
												))}
										</LineChart>
									</ResponsiveContainer>
								</div>
							</div>
						) : null}

						{tableSections.map((section) => {
							const rows = section.rows.slice(0, 60);
							const columns = Object.keys(rows[0] || {}).slice(0, 8);
							if (rows.length < 1 || columns.length < 1) {
								return null;
							}
							return (
								<div key={section.key} className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3">
									<p className="mb-2 text-[#f1f1f3]">{section.key}</p>
									<div className="overflow-auto">
										<table className="min-w-full text-left text-xs">
											<thead className="text-[#9ca3af]">
												<tr>
													{columns.map((column) => (
														<th key={column} className="px-2 py-1">
															{column}
														</th>
													))}
												</tr>
											</thead>
											<tbody>
												{rows.map((row, rowIndex) => (
													<tr key={`${section.key}-${rowIndex}`} className="border-t border-[#2a2a35]">
														{columns.map((column) => (
															<td key={column} className="px-2 py-1 text-[#d1d5db]">
																{stringifyValue((row as any)[column])}
															</td>
														))}
													</tr>
												))}
											</tbody>
										</table>
									</div>
								</div>
							);
						})}
					</div>
				)}
			</div>

			<Modal
				open={Boolean(selectedAuditLog)}
				onClose={() => setSelectedAuditLog(null)}
				title="Audit Log Details"
				t={t}
			>
				{selectedAuditLog ? (
					<div className="space-y-3 text-xs">
						<div className="grid grid-cols-1 gap-2 md:grid-cols-2">
							<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-2">
								<p className="text-[#9ca3af]">Timestamp</p>
								<p>{toDisplayDate(selectedAuditLog.timestamp)}</p>
							</div>
							<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-2">
								<p className="text-[#9ca3af]">User</p>
								<p>
									{selectedAuditLog.userName} ({selectedAuditLog.userRole})
								</p>
							</div>
							<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-2">
								<p className="text-[#9ca3af]">Module / Action</p>
								<p>
									{selectedAuditLog.module} / {selectedAuditLog.action}
								</p>
							</div>
							<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-2">
								<p className="text-[#9ca3af]">Entity</p>
								<p>
									{selectedAuditLog.entityLabel || "-"}
									{selectedAuditLog.entityId ? ` (#${selectedAuditLog.entityId})` : ""}
								</p>
							</div>
						</div>
						<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-2">
							<p className="text-[#9ca3af]">Details</p>
							<p>{selectedAuditLog.details || "-"}</p>
						</div>
						<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-2">
							<p className="mb-2 text-[#9ca3af]">Diff (Old vs New)</p>
							<div className="max-h-52 space-y-1 overflow-auto">
								{auditDiffRows.length < 1 ? (
									<p className="text-[#9ca3af]">No diff available.</p>
								) : (
									auditDiffRows.map((row) => (
										<div
											key={row.key}
											className={cx(
												"rounded border px-2 py-1",
												row.changeType === "added"
													? "border-[#22c55e]/30 bg-[#22c55e]/10"
													: row.changeType === "removed"
														? "border-[#ef4444]/30 bg-[#ef4444]/10"
														: row.changeType === "changed"
															? "border-[#f59e0b]/30 bg-[#f59e0b]/10"
															: "border-[#2a2a35]",
											)}
										>
											<p className="font-medium text-[#f1f1f3]">{row.key}</p>
											<p className="text-[#fca5a5]">Old: {row.oldText || "-"}</p>
											<p className="text-[#86efac]">New: {row.newText || "-"}</p>
										</div>
									))
								)}
							</div>
						</div>
					</div>
				) : null}
			</Modal>
		</div>
	);
}

export default memo(ReportsPage);
