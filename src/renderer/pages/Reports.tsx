import {
	endOfDay,
	endOfMonth,
	endOfWeek,
	endOfYear,
	format,
	startOfDay,
	startOfMonth,
	startOfWeek,
	startOfYear,
	subDays,
} from "date-fns";
import {
	Bar,
	BarChart,
	CartesianGrid,
	Legend,
	Line,
	LineChart,
	ResponsiveContainer,
	Tooltip,
	XAxis,
	YAxis,
} from "recharts";
import {
	Activity,
	ArrowDownLeft,
	ArrowUpRight,
	Banknote,
	Boxes,
	CalendarDays,
	CircleDollarSign,
	CreditCard,
	FileBarChart,
	FileText,
	Landmark,
	PackageSearch,
	Receipt,
	RefreshCw,
	RotateCcw,
	ShoppingBag,
	Store,
	TrendingDown,
	TrendingUp,
	Users,
	WalletCards,
	Warehouse,
	Wrench,
} from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { formatHumanDateTime } from "../../lib/dateTime";
import { localizeErrorMessage } from "../../lib/lang";
import { cn } from "../../lib/utils";
import { useLang } from "../hooks/useLang";
import { useAppActionsStore } from "../stores/appActionsStore";

type DatePreset = "today" | "yesterday" | "week" | "month" | "year" | "custom";
type ViewMode = "simple" | "details";
type MetricTone = "green" | "red" | "amber" | "blue" | "neutral";
type DetailGroupKey =
	| "profit"
	| "cash"
	| "inventory"
	| "suppliers"
	| "activity";

type OperationalReport = {
	period?: { startDate?: string; endDate?: string };
	summary?: Record<string, number>;
	details?: Record<string, Array<Record<string, unknown>>>;
	notes?: Record<string, string>;
};

type DetailColumn = {
	key: string;
	label: string;
	money?: boolean;
	date?: boolean;
};

type DetailReportConfig = {
	key: string;
	label: string;
	description: string;
	kind: "report" | "audit" | "cashier-activity" | "operational";
	operationalKey?: string;
	columns?: DetailColumn[];
};

type DetailGroup = {
	key: DetailGroupKey;
	label: string;
	description: string;
	reports: DetailReportConfig[];
};

type MetricCard = {
	key: string;
	title: string;
	help: string;
	value: unknown;
	tone: MetricTone;
	icon: typeof ShoppingBag;
};

type ChartSection = {
	key: string;
	xKey: string;
	valueKeys: string[];
	rows: Array<Record<string, unknown>>;
	isTimeSeries: boolean;
};

const toIsoDate = (date: Date) => format(date, "yyyy-MM-dd");

const toNumber = (value: unknown, fallback = 0) => {
	const parsed = Number.parseFloat(`${value ?? ""}`);
	return Number.isFinite(parsed) ? parsed : fallback;
};

const presetRange = (preset: DatePreset) => {
	const now = new Date();
	if (preset === "yesterday") {
		const yesterday = subDays(now, 1);
		return {
			from: toIsoDate(startOfDay(yesterday)),
			to: toIsoDate(endOfDay(yesterday)),
		};
	}
	if (preset === "week") {
		return {
			from: toIsoDate(startOfWeek(now, { weekStartsOn: 6 })),
			to: toIsoDate(endOfWeek(now, { weekStartsOn: 6 })),
		};
	}
	if (preset === "month") {
		return {
			from: toIsoDate(startOfMonth(now)),
			to: toIsoDate(endOfMonth(now)),
		};
	}
	if (preset === "year") {
		return { from: toIsoDate(startOfYear(now)), to: toIsoDate(endOfYear(now)) };
	}
	return { from: toIsoDate(startOfDay(now)), to: toIsoDate(endOfDay(now)) };
};

const toneClasses: Record<MetricTone, string> = {
	green:
		"border-[color-mix(in_srgb,var(--success)_35%,var(--border))] bg-[color-mix(in_srgb,var(--success)_12%,var(--surface))]",
	red: "border-[color-mix(in_srgb,var(--danger)_35%,var(--border))] bg-[color-mix(in_srgb,var(--danger)_10%,var(--surface))]",
	amber:
		"border-[color-mix(in_srgb,var(--warning)_36%,var(--border))] bg-[color-mix(in_srgb,var(--warning)_12%,var(--surface))]",
	blue: "border-[color-mix(in_srgb,var(--primary)_34%,var(--border))] bg-[color-mix(in_srgb,var(--primary)_10%,var(--surface))]",
	neutral:
		"border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_88%,var(--bg))]",
};

const iconClasses: Record<MetricTone, string> = {
	green:
		"bg-[color-mix(in_srgb,var(--success)_16%,transparent)] text-[var(--success)]",
	red: "bg-[color-mix(in_srgb,var(--danger)_14%,transparent)] text-[var(--danger)]",
	amber:
		"bg-[color-mix(in_srgb,var(--warning)_16%,transparent)] text-[var(--warning)]",
	blue: "bg-[color-mix(in_srgb,var(--primary)_14%,transparent)] text-[var(--primary)]",
	neutral:
		"bg-[color-mix(in_srgb,var(--muted)_18%,transparent)] text-[var(--subtle)]",
};

const PAGE_SHELL =
	"reports-erp space-y-4 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3 text-[var(--text)]";
const PANEL =
	"rounded-md border border-[var(--border)] bg-[var(--surface)] shadow-sm";
const PANEL_MUTED =
	"rounded-md border border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_82%,var(--bg))]";
const CONTROL =
	"h-10 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-[var(--text)] outline-none transition focus:border-[var(--primary)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--primary)_22%,transparent)]";
const CHART_COLORS = [
	"var(--primary)",
	"var(--success)",
	"var(--warning)",
	"var(--danger)",
	"var(--subtle)",
];

const valueLabel = (value: unknown, fallback = "-") => {
	if (value === null || value === undefined || value === "") {
		return fallback;
	}
	if (typeof value === "object") {
		try {
			return JSON.stringify(value);
		} catch {
			return fallback;
		}
	}
	return `${value}`;
};

const isMoneyKey = (key: string) =>
	/(amount|total|revenue|profit|cost|paid|due|debt|cash|tax|value|expense|discount|refund|remaining|balance|owed|sales|cogs|margin)/i.test(
		key,
	);

const isDateKey = (key: string) =>
	/(date|time|at|timestamp|dueDate)/i.test(key);

const flattenScalars = (
	value: unknown,
	prefix = "",
	output: Array<{ key: string; value: unknown }> = [],
) => {
	if (value === null || value === undefined) {
		return output;
	}
	if (Array.isArray(value)) {
		return output;
	}
	if (typeof value === "object") {
		for (const [key, nested] of Object.entries(
			value as Record<string, unknown>,
		)) {
			flattenScalars(nested, prefix ? `${prefix}.${key}` : key, output);
		}
		return output;
	}
	output.push({ key: prefix || "value", value });
	return output;
};

const collectTables = (
	value: unknown,
	prefix = "",
	output: Array<{ key: string; rows: Array<Record<string, unknown>> }> = [],
) => {
	if (Array.isArray(value)) {
		const rows = value.filter(
			(row): row is Record<string, unknown> =>
				Boolean(row) && typeof row === "object" && !Array.isArray(row),
		);
		if (rows.length > 0) {
			output.push({ key: prefix || "rows", rows });
		}
		return output;
	}
	if (!value || typeof value !== "object") {
		return output;
	}
	for (const [key, nested] of Object.entries(
		value as Record<string, unknown>,
	)) {
		collectTables(nested, prefix ? `${prefix}.${key}` : key, output);
	}
	return output;
};

const normalizeKey = (key: string) =>
	key
		.replace(/([a-z0-9])([A-Z])/g, "$1_$2")
		.replace(/[.\-\s/]+/g, "_")
		.replace(/__+/g, "_")
		.toLowerCase();

const humanizeKeyFromTokens = (key: string, t: (key: string) => string) => {
	const normalized = normalizeKey(key);
	const directField = t(`reportFields.${normalized}`);
	if (directField !== `reportFields.${normalized}`) {
		return directField;
	}
	const directPage = t(`reportsPage.fields.${normalized}`);
	if (directPage !== `reportsPage.fields.${normalized}`) {
		return directPage;
	}
	return normalized
		.split("_")
		.filter(Boolean)
		.map((part) => {
			const token = t(`reportTokens.${part}`);
			return token === `reportTokens.${part}` ? part.toUpperCase() : token;
		})
		.join(" ");
};

const translateReportValue = (value: unknown, t: (key: string) => string) => {
	if (typeof value !== "string") {
		return valueLabel(value);
	}
	const normalized = normalizeKey(value);
	const translated = t(`reportValues.${normalized}`);
	return translated === `reportValues.${normalized}` ? value : translated;
};

const buildChartSection = (
	key: string,
	rows: Array<Record<string, unknown>>,
): ChartSection | null => {
	if (rows.length < 2) {
		return null;
	}
	const columns = Array.from(new Set(rows.flatMap((row) => Object.keys(row))));
	const numericKeys = columns.filter((column) =>
		rows.some((row) => Number.isFinite(Number(row[column]))),
	);
	if (numericKeys.length < 1) {
		return null;
	}
	const xKey =
		columns.find((column) => isDateKey(column)) ||
		columns.find((column) => !numericKeys.includes(column)) ||
		columns[0];
	const valueKeys = numericKeys.filter((column) => column !== xKey).slice(0, 3);
	if (valueKeys.length < 1) {
		return null;
	}
	return {
		key,
		xKey,
		valueKeys,
		rows: rows.slice(0, 18),
		isTimeSeries: isDateKey(xKey),
	};
};

function ReportsPage() {
	const { t, uiLanguage } = useLang();
	const isRtl = uiLanguage === "ar";
	const rp = useCallback((key: string) => t(`reportsPage.${key}`), [t]);
	const { api, money, addToast } = useAppActionsStore(
		useShallow((state) => ({
			api: state.actions.api,
			money: state.actions.money,
			addToast: state.actions.addToast,
		})),
	);

	const [viewMode, setViewMode] = useState<ViewMode>("simple");
	const [preset, setPreset] = useState<DatePreset>("today");
	const [range, setRange] = useState(() => presetRange("today"));
	const [report, setReport] = useState<OperationalReport>({});
	const [isLoading, setIsLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [detailGroup, setDetailGroup] = useState<DetailGroupKey>("profit");
	const [selectedReportKey, setSelectedReportKey] =
		useState("income-statement");
	const [detailPayload, setDetailPayload] = useState<Record<
		string,
		unknown
	> | null>(null);
	const [detailLoading, setDetailLoading] = useState(false);
	const [detailError, setDetailError] = useState<string | null>(null);

	const formatMoney = useCallback(
		(value: unknown) => money(toNumber(value, 0)),
		[money],
	);
	const formatDate = useCallback(
		(value: unknown) =>
			formatHumanDateTime(
				typeof value === "string" ? value : valueLabel(value, ""),
				uiLanguage,
				"-",
			),
		[uiLanguage],
	);

	const loadOperationalReport = useCallback(async () => {
		if (!api?.reports?.getOperationalReport) {
			setError(rp("errors.operationalApiUnavailable"));
			return;
		}
		setIsLoading(true);
		setError(null);
		try {
			const nextReport = (await api.reports.getOperationalReport({
				startDate: range.from,
				endDate: range.to,
				includeDetails: false,
			})) as OperationalReport;
			setReport(nextReport || {});
		} catch (err) {
			const message =
				err instanceof Error
					? localizeErrorMessage(uiLanguage, err.message)
					: rp("errors.loadReportsFailed");
			setError(message);
			addToast?.("error", message);
		} finally {
			setIsLoading(false);
		}
	}, [addToast, api, range.from, range.to, rp, uiLanguage]);

	useEffect(() => {
		void loadOperationalReport();
	}, [loadOperationalReport]);

	const operationalColumns = useMemo<Record<string, DetailColumn[]>>(
		() => ({
			salesInvoices: [
				{
					key: "invoiceNumber",
					label: rp("columns.invoice"),
				},
				{
					key: "date",
					label: t("common.date"),
					date: true,
				},
				{ key: "customer", label: t("common.customer") },
				{
					key: "paymentType",
					label: rp("columns.payment"),
				},
				{
					key: "total",
					label: t("common.total"),
					money: true,
				},
				{
					key: "paid",
					label: rp("columns.paid"),
					money: true,
				},
				{
					key: "remaining",
					label: rp("columns.due"),
					money: true,
				},
				{
					key: "expectedProfit",
					label: rp("columns.profit"),
					money: true,
				},
				{
					key: "returnedAmount",
					label: rp("columns.returned"),
					money: true,
				},
			],
			returns: [
				{ key: "saleNumber", label: rp("columns.invoice") },
				{
					key: "date",
					label: t("common.date"),
					date: true,
				},
				{ key: "product", label: rp("columns.product") },
				{ key: "quantity", label: rp("columns.quantity") },
				{
					key: "returnValue",
					label: rp("columns.returnValue"),
					money: true,
				},
				{
					key: "returnedCost",
					label: rp("columns.returnedCost"),
					money: true,
				},
				{
					key: "profitImpact",
					label: rp("columns.profitImpact"),
					money: true,
				},
				{
					key: "cashRefund",
					label: rp("columns.cashRefund"),
					money: true,
				},
				{
					key: "debtReduction",
					label: rp("columns.debtReduction"),
					money: true,
				},
			],
			inventoryMovements: [
				{
					key: "date",
					label: t("common.date"),
					date: true,
				},
				{ key: "product", label: rp("columns.product") },
				{
					key: "movementType",
					label: rp("columns.movement"),
				},
				{ key: "delta", label: rp("columns.change") },
				{
					key: "unitCost",
					label: rp("columns.unitCost"),
					money: true,
				},
				{
					key: "affectedValue",
					label: rp("columns.affectedValue"),
					money: true,
				},
			],
			inventoryAdjustments: [
				{
					key: "date",
					label: t("common.date"),
					date: true,
				},
				{ key: "product", label: rp("columns.product") },
				{ key: "quantityBefore", label: rp("columns.before") },
				{
					key: "actualQuantity",
					label: rp("columns.actual"),
				},
				{ key: "difference", label: rp("columns.difference") },
				{ key: "adjustmentType", label: t("common.type") },
				{
					key: "unitCost",
					label: rp("columns.unitCost"),
					money: true,
				},
				{
					key: "financialImpact",
					label: rp("columns.financialImpact"),
					money: true,
				},
				{ key: "reason", label: rp("columns.reason") },
				{ key: "user", label: t("reports.user") },
			],
			damagedStock: [
				{
					key: "date",
					label: t("common.date"),
					date: true,
				},
				{ key: "product", label: rp("columns.product") },
				{ key: "quantity", label: rp("columns.quantity") },
				{
					key: "unitCost",
					label: rp("columns.unitCost"),
					money: true,
				},
				{
					key: "totalLoss",
					label: rp("columns.totalLoss"),
					money: true,
				},
				{ key: "reason", label: rp("columns.reason") },
				{ key: "user", label: t("reports.user") },
				{ key: "notes", label: t("common.notes") },
			],
			cashMovements: [
				{
					key: "date",
					label: t("common.date"),
					date: true,
				},
				{ key: "direction", label: rp("columns.direction") },
				{ key: "source", label: rp("columns.source") },
				{ key: "method", label: rp("columns.method") },
				{
					key: "amount",
					label: t("reportFields.amount"),
					money: true,
				},
				{ key: "reference", label: rp("columns.reference") },
			],
			repairJobsFinancial: [
				{
					key: "invoiceNumber",
					label: rp("columns.invoice"),
				},
				{
					key: "invoiceDate",
					label: t("common.date"),
					date: true,
				},
				{ key: "customer", label: t("common.customer") },
				{ key: "device", label: t("reportFields.device") },
				{
					key: "status",
					label: rp("columns.repairStatus"),
				},
				{
					key: "actualRevenue",
					label: rp("columns.actualRevenue"),
					money: true,
				},
				{
					key: "expectedRevenue",
					label: rp("columns.expectedRevenue"),
					money: true,
				},
				{
					key: "partsUsed",
					label: rp("columns.partsUsed"),
				},
				{
					key: "partsSales",
					label: rp("columns.partsSales"),
					money: true,
				},
				{
					key: "partsCost",
					label: t("reportFields.parts_cost"),
					money: true,
				},
				{
					key: "partsProfit",
					label: rp("columns.partsProfit"),
					money: true,
				},
				{
					key: "laborCharge",
					label: rp("columns.laborProfit"),
					money: true,
				},
				{
					key: "actualProfit",
					label: rp("columns.actualProfit"),
					money: true,
				},
				{
					key: "expectedProfit",
					label: rp("columns.expectedProfit"),
					money: true,
				},
				{
					key: "paymentMethod",
					label: rp("columns.payment"),
				},
				{
					key: "amountPaid",
					label: rp("columns.paid"),
					money: true,
				},
				{
					key: "amountDue",
					label: rp("columns.remaining"),
					money: true,
				},
			],
		}),
		[rp, t],
	);

	const detailGroups = useMemo<DetailGroup[]>(
		() => [
			{
				key: "profit",
				label: rp("groups.profit.label"),
				description: rp("groups.profit.description"),
				reports: [
					{
						key: "income-statement",
						label: t("reportsTabs.incomeStatement"),
						description: rp("reports.incomeStatement.description"),
						kind: "report",
					},
					{
						key: "repair-jobs-financial",
						label: rp("reports.repairJobsFinancial.label"),
						description: rp("reports.repairJobsFinancial.description"),
						kind: "report",
						columns: operationalColumns.repairJobsFinancial,
					},
					{
						key: "customer-revenue",
						label: t("reportsTabs.customerRevenue"),
						description: rp("reports.customerRevenue.description"),
						kind: "report",
					},
					{
						key: "product-performance",
						label: t("reportsTabs.productPerformance"),
						description: rp("reports.productPerformance.description"),
						kind: "report",
					},
					{
						key: "tax-report",
						label: t("reportsTabs.tax"),
						description: rp("reports.tax.description"),
						kind: "report",
					},
					{
						key: "salesInvoices",
						label: rp("reports.salesInvoices.label"),
						description: rp("reports.salesInvoices.description"),
						kind: "operational",
						operationalKey: "salesInvoices",
						columns: operationalColumns.salesInvoices,
					},
					{
						key: "returns",
						label: rp("reports.returns.label"),
						description: rp("reports.returns.description"),
						kind: "operational",
						operationalKey: "returns",
						columns: operationalColumns.returns,
					},
				],
			},
			{
				key: "cash",
				label: rp("groups.cash.label"),
				description: rp("groups.cash.description"),
				reports: [
					{
						key: "cash-flow",
						label: t("reportsTabs.cashFlow"),
						description: rp("reports.cashFlow.description"),
						kind: "report",
					},
					{
						key: "cashier-shift",
						label: t("reportsTabs.cashierShift"),
						description: rp("reports.cashierShift.description"),
						kind: "report",
					},
					{
						key: "cashier-activity",
						label: t("reportsTabs.cashierActivity"),
						description: rp("reports.cashierActivity.description"),
						kind: "cashier-activity",
					},
					{
						key: "cashMovements",
						label: rp("reports.cashMovements.label"),
						description: rp("reports.cashMovements.description"),
						kind: "operational",
						operationalKey: "cashMovements",
						columns: operationalColumns.cashMovements,
					},
				],
			},
			{
				key: "inventory",
				label: rp("groups.inventory.label"),
				description: rp("groups.inventory.description"),
				reports: [
					{
						key: "inventory-valuation",
						label: t("reportsTabs.inventoryValuation"),
						description: rp("reports.inventoryValuation.description"),
						kind: "report",
					},
					{
						key: "inventoryMovements",
						label: rp("reports.inventoryMovements.label"),
						description: rp("reports.inventoryMovements.description"),
						kind: "operational",
						operationalKey: "inventoryMovements",
						columns: operationalColumns.inventoryMovements,
					},
					{
						key: "inventoryAdjustments",
						label: rp("reports.inventoryAdjustments.label"),
						description: rp("reports.inventoryAdjustments.description"),
						kind: "operational",
						operationalKey: "inventoryAdjustments",
						columns: operationalColumns.inventoryAdjustments,
					},
					{
						key: "damagedStock",
						label: rp("reports.damagedStock.label"),
						description: rp("reports.damagedStock.description"),
						kind: "operational",
						operationalKey: "damagedStock",
						columns: operationalColumns.damagedStock,
					},
					{
						key: "product-performance",
						label: t("reportsTabs.productPerformance"),
						description: rp("reports.productPerformanceInventory.description"),
						kind: "report",
					},
				],
			},
			{
				key: "suppliers",
				label: rp("groups.suppliers.label"),
				description: rp("groups.suppliers.description"),
				reports: [
					{
						key: "supplier-purchasing",
						label: t("reportsTabs.supplierPurchasing"),
						description: rp("reports.supplierPurchasing.description"),
						kind: "report",
					},
					{
						key: "supplier-debits",
						label: t("reportsTabs.supplierDebits"),
						description: rp("reports.supplierDebits.description"),
						kind: "report",
					},
				],
			},
			{
				key: "activity",
				label: rp("groups.activity.label"),
				description: rp("groups.activity.description"),
				reports: [
					{
						key: "audit-log",
						label: t("reportsTabs.activityLog"),
						description: rp("reports.auditLog.description"),
						kind: "audit",
					},
					{
						key: "cashier-activity",
						label: t("reportsTabs.cashierActivity"),
						description: rp("reports.cashierActivityShort.description"),
						kind: "cashier-activity",
					},
				],
			},
		],
		[operationalColumns, rp, t],
	);

	const activeGroup =
		detailGroups.find((group) => group.key === detailGroup) || detailGroups[0];
	const selectedReport =
		activeGroup.reports.find((item) => item.key === selectedReportKey) ||
		activeGroup.reports[0];

	useEffect(() => {
		if (!activeGroup.reports.some((item) => item.key === selectedReportKey)) {
			setSelectedReportKey(activeGroup.reports[0]?.key || "");
		}
	}, [activeGroup, selectedReportKey]);

	const loadDetailReport = useCallback(async () => {
		if (viewMode !== "details" || !selectedReport) {
			return;
		}
		setDetailLoading(true);
		setDetailError(null);
		try {
			const payload = {
				startDate: range.from,
				endDate: range.to,
				from: range.from,
				to: range.to,
			};
			if (selectedReport.kind === "operational") {
				const operationalKey = selectedReport.operationalKey || "";
				const detailedReport = (await api.reports.getOperationalReport({
					startDate: range.from,
					endDate: range.to,
					includeDetails: true,
					detailKeys: [operationalKey],
				})) as OperationalReport;
				setDetailPayload({
					rows: detailedReport.details?.[operationalKey] || [],
				});
				return;
			}
			if (selectedReport.kind === "audit") {
				const result = await api.audit.getLogs({
					from: range.from,
					to: range.to,
					page: 1,
					pageSize: 200,
				});
				setDetailPayload(result as Record<string, unknown>);
				return;
			}
			if (selectedReport.kind === "cashier-activity") {
				const result = await api.audit.getCashierActivity();
				setDetailPayload(result as Record<string, unknown>);
				return;
			}

			const reportsApi = api.reports || {};
			const reportLoaders: Record<
				string,
				() => Promise<Record<string, unknown>>
			> = {
				"income-statement": () => reportsApi.getIncomeStatement(payload),
				"cash-flow": () => reportsApi.getCashFlow(payload),
				"product-performance": () => reportsApi.getProductPerformance(payload),
				"tax-report": () => reportsApi.getTaxReport(payload),
				"inventory-valuation": () => reportsApi.getInventoryValuation(payload),
				"supplier-purchasing": () => reportsApi.getSupplierPurchasing(payload),
				"supplier-debits": () => reportsApi.getSupplierDebits(payload),
				"customer-revenue": () => reportsApi.getCustomerRevenue(payload),
				"cashier-shift": () => reportsApi.getCashierShift(payload),
				"repair-jobs-financial": () =>
					reportsApi.getRepairJobsFinancial(payload),
			};
			const loader = reportLoaders[selectedReport.key];
			if (!loader) {
				throw new Error(rp("errors.unsupportedReport"));
			}
			setDetailPayload(await loader());
		} catch (err) {
			const message =
				err instanceof Error
					? localizeErrorMessage(uiLanguage, err.message)
					: rp("errors.loadReportFailed");
			setDetailError(message);
		} finally {
			setDetailLoading(false);
		}
	}, [api, range.from, range.to, rp, selectedReport, uiLanguage, viewMode]);

	useEffect(() => {
		void loadDetailReport();
	}, [loadDetailReport]);

	const summary = report.summary || {};
	const periodMetrics = useMemo<MetricCard[]>(
		() => [
			{
				key: "grossSales",
				title: rp("metrics.grossSales.title"),
				help: rp("metrics.grossSales.help"),
				value: summary.grossSales,
				tone: "blue",
				icon: ShoppingBag,
			},
			{
				key: "discounts",
				title: t("reportFields.discounts"),
				help: rp("metrics.discounts.help"),
				value: summary.discounts,
				tone: "amber",
				icon: TrendingDown,
			},
			{
				key: "returns",
				title: t("reports.refunds"),
				help: rp("metrics.returns.help"),
				value: summary.returns,
				tone: "red",
				icon: RotateCcw,
			},
			{
				key: "netRevenue",
				title: t("reportFields.net_revenue"),
				help: rp("metrics.netRevenue.help"),
				value: summary.netRevenue,
				tone: "green",
				icon: CircleDollarSign,
			},
			{
				key: "netCogs",
				title: rp("metrics.netCogs.title"),
				help: rp("metrics.netCogs.help"),
				value: summary.netCogs,
				tone: "neutral",
				icon: Boxes,
			},
			{
				key: "grossProfit",
				title: t("reportFields.gross_profit"),
				help: rp("metrics.grossProfit.help"),
				value: summary.grossProfit,
				tone: toNumber(summary.grossProfit, 0) >= 0 ? "green" : "red",
				icon: TrendingUp,
			},
			{
				key: "expenses",
				title: t("nav.expenses"),
				help: rp("metrics.expenses.help"),
				value: summary.expenses,
				tone: "red",
				icon: Receipt,
			},
			{
				key: "inventoryLosses",
				title: rp("metrics.inventoryLosses.title"),
				help: rp("metrics.inventoryLosses.help"),
				value: summary.inventoryLosses,
				tone: "red",
				icon: Boxes,
			},
			{
				key: "netProfit",
				title: rp("metrics.finalNetProfit.title"),
				help: rp("metrics.finalNetProfitWithLosses.help"),
				value: summary.netProfit,
				tone: toNumber(summary.netProfit, 0) >= 0 ? "green" : "red",
				icon: Banknote,
			},
		],
		[rp, summary, t],
	);

	const cashDebtMetrics = useMemo<MetricCard[]>(
		() => [
			{
				key: "cashIn",
				title: rp("metrics.cashIn.title"),
				help: rp("metrics.cashIn.help"),
				value: summary.cashIn,
				tone: "green",
				icon: ArrowDownLeft,
			},
			{
				key: "cashOut",
				title: rp("metrics.cashOut.title"),
				help: rp("metrics.cashOut.help"),
				value: summary.cashOut,
				tone: "red",
				icon: ArrowUpRight,
			},
			{
				key: "cashFlow",
				title: rp("metrics.cashFlow.title"),
				help: rp("metrics.cashFlow.help"),
				value: summary.cashFlow,
				tone: toNumber(summary.cashFlow, 0) >= 0 ? "green" : "red",
				icon: Landmark,
			},
			{
				key: "customerReceivables",
				title: rp("metrics.customerReceivables.title"),
				help: rp("metrics.customerReceivables.help"),
				value: summary.customerReceivables,
				tone: "amber",
				icon: WalletCards,
			},
			{
				key: "supplierDebts",
				title: t("reportsTabs.supplierDebits"),
				help: rp("metrics.supplierDebts.help"),
				value: summary.totalSupplierDebts,
				tone: "amber",
				icon: CreditCard,
			},
		],
		[rp, summary, t],
	);

	const repairMetrics = useMemo<MetricCard[]>(
		() => [
			{
				key: "salesRevenue",
				title: t("reportFields.sales_revenue"),
				help: rp("metrics.salesRevenue.help"),
				value: summary.salesRevenue,
				tone: "blue",
				icon: ShoppingBag,
			},
			{
				key: "serviceRevenue",
				title: t("reportFields.repair_revenue"),
				help: rp("metrics.serviceRevenue.help"),
				value: summary.serviceRevenue,
				tone: "green",
				icon: Wrench,
			},
			{
				key: "totalRevenue",
				title: t("reportFields.total_revenue"),
				help: rp("metrics.totalRevenue.help"),
				value: summary.totalRevenue,
				tone: "green",
				icon: CircleDollarSign,
			},
			{
				key: "repairPartsCost",
				title: rp("metrics.repairPartsCost.title"),
				help: rp("metrics.repairPartsCost.help"),
				value: summary.repairPartsCost,
				tone: "neutral",
				icon: Boxes,
			},
			{
				key: "repairPartsProfit",
				title: rp("metrics.repairPartsProfit.title"),
				help: rp("metrics.repairPartsProfit.help"),
				value: summary.repairPartsProfit,
				tone: toNumber(summary.repairPartsProfit, 0) >= 0 ? "green" : "red",
				icon: TrendingUp,
			},
			{
				key: "repairLaborProfit",
				title: rp("metrics.repairLaborProfit.title"),
				help: rp("metrics.repairLaborProfit.help"),
				value: summary.repairLaborProfit,
				tone: "green",
				icon: Banknote,
			},
			{
				key: "totalRepairProfit",
				title: rp("metrics.totalRepairProfit.title"),
				help: rp("metrics.totalRepairProfit.help"),
				value: summary.totalRepairProfit,
				tone: toNumber(summary.totalRepairProfit, 0) >= 0 ? "green" : "red",
				icon: Wrench,
			},
			{
				key: "netProfit",
				title: rp("metrics.finalNetProfit.title"),
				help: rp("metrics.finalNetProfit.help"),
				value: summary.netProfit,
				tone: toNumber(summary.netProfit, 0) >= 0 ? "green" : "red",
				icon: Banknote,
			},
		],
		[rp, summary, t],
	);

	const inventoryMetrics = useMemo<MetricCard[]>(
		() => [
			{
				key: "stockCostValue",
				title: rp("metrics.stockCostValue.title"),
				help: rp("metrics.stockCostValue.help"),
				value: summary.stockCostValue,
				tone: "blue",
				icon: Warehouse,
			},
			{
				key: "expectedSaleValue",
				title: rp("metrics.expectedSaleValue.title"),
				help: rp("metrics.expectedSaleValue.help"),
				value: summary.expectedSaleValue,
				tone: "neutral",
				icon: Store,
			},
			{
				key: "expectedInventoryProfit",
				title: rp("metrics.expectedInventoryProfit.title"),
				help: rp("metrics.expectedInventoryProfit.help"),
				value: summary.expectedInventoryProfit,
				tone: "green",
				icon: PackageSearch,
			},
		],
		[rp, summary],
	);

	const datePresets: Array<{ key: DatePreset; label: string }> = [
		{ key: "today", label: t("reports.today") },
		{ key: "yesterday", label: t("reportTokens.yesterday") },
		{ key: "week", label: t("reports.thisWeek") },
		{ key: "month", label: t("reports.thisMonth") },
		{ key: "year", label: t("reports.thisYear") },
		{ key: "custom", label: rp("filters.customRange") },
	];

	const renderMetricSection = (
		title: string,
		description: string,
		metrics: MetricCard[],
	) => (
		<section className="space-y-3">
			<div>
				<h2 className="text-xl font-semibold text-[var(--text)]">{title}</h2>
				<p className="mt-1 text-sm text-[var(--muted)]">{description}</p>
			</div>
			<div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
				{metrics.map((metric) => {
					const Icon = metric.icon;
					return (
						<div
							key={metric.key}
							className={cn("rounded-md border p-4", toneClasses[metric.tone])}
							title={metric.help}
						>
							<div className="flex items-start justify-between gap-3">
								<div className="min-w-0">
									<p className="text-md font-bold text-[var(--text)]">
										{metric.title}
									</p>
									<p className="mt-2 text-2xl font-semibold text-[var(--text)]">
										{formatMoney(metric.value)}
									</p>
								</div>
								<span
									className={cn(
										"flex h-10 w-10 shrink-0 items-center justify-center rounded-md",
										iconClasses[metric.tone],
									)}
								>
									<Icon size={19} />
								</span>
							</div>
							<p className="mt-3 text-xs leading-5 text-[var(--muted)]">
								{metric.help}
							</p>
						</div>
					);
				})}
			</div>
		</section>
	);

	const formatCell = (key: string, value: unknown, column?: DetailColumn) => {
		if (column?.money || isMoneyKey(key)) {
			return formatMoney(value);
		}
		if (column?.date || isDateKey(key)) {
			return formatDate(value);
		}
		return translateReportValue(value, t);
	};

	const renderRowsTable = (
		rows: Array<Record<string, unknown>>,
		columns?: DetailColumn[],
	) => {
		const visibleRows = rows.slice(0, 250);
		const resolvedColumns =
			columns ||
			Array.from(
				new Set(
					visibleRows
						.slice(0, 20)
						.flatMap((row) => Object.keys(row || {}).slice(0, 12)),
				),
			).map((key) => ({ key, label: humanizeKeyFromTokens(key, t) }));

		if (visibleRows.length < 1) {
			return (
				<div
					className={cn(
						PANEL_MUTED,
						"p-8 text-center text-sm text-[var(--muted)]",
					)}
				>
					{detailLoading ? t("app.loading") : rp("states.noRecords")}
				</div>
			);
		}

		return (
			<div className="overflow-x-auto rounded-md border border-[var(--border)] bg-[var(--surface)]">
				<table className="min-w-full border-collapse text-sm">
					<thead>
						<tr className="border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_82%,var(--bg))] text-[var(--subtle)]">
							{resolvedColumns.map((column) => (
								<th
									key={column.key}
									className="whitespace-nowrap px-3 py-3 text-start font-medium"
								>
									{column.label}
								</th>
							))}
						</tr>
					</thead>
					<tbody>
						{visibleRows.map((row, index) => (
							<tr
								key={index}
								className="border-b border-[var(--border)] text-[var(--text)] transition hover:bg-[color-mix(in_srgb,var(--primary)_8%,var(--surface))]"
							>
								{resolvedColumns.map((column) => (
									<td
										key={column.key}
										className="max-w-[340px] whitespace-nowrap px-3 py-3"
									>
										{formatCell(column.key, row[column.key], column)}
									</td>
								))}
							</tr>
						))}
					</tbody>
				</table>
			</div>
		);
	};

	const renderChart = (chart: ChartSection | null) => {
		if (!chart) {
			return null;
		}
		const chartRows = chart.rows.map((row) => ({
			...row,
			[chart.xKey]: isDateKey(chart.xKey)
				? formatDate(row[chart.xKey])
				: translateReportValue(row[chart.xKey], t),
			...Object.fromEntries(
				chart.valueKeys.map((key) => [key, toNumber(row[key], 0)]),
			),
		}));
		const ChartComponent = chart.isTimeSeries ? LineChart : BarChart;

		return (
			<div className={cn(PANEL_MUTED, "p-3")}>
				<div className="mb-2 flex items-center justify-between gap-3">
					<h3 className="text-sm font-semibold text-[var(--text)]">
						{rp("charts.preview")}
					</h3>
					<span className="text-xs text-[var(--muted)]">
						{humanizeKeyFromTokens(chart.xKey, t)}
					</span>
				</div>
				<div className="h-64">
					<ResponsiveContainer width="100%" height="100%">
						<ChartComponent data={chartRows}>
							<CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
							<XAxis
								dataKey={chart.xKey}
								tick={{ fill: "var(--muted)", fontSize: 12 }}
								axisLine={{ stroke: "var(--border)" }}
								tickLine={{ stroke: "var(--border)" }}
								reversed={isRtl}
							/>
							<YAxis
								tick={{ fill: "var(--muted)", fontSize: 12 }}
								axisLine={{ stroke: "var(--border)" }}
								tickLine={{ stroke: "var(--border)" }}
								orientation={isRtl ? "right" : "left"}
							/>
							<Tooltip
								formatter={(value, name) => [
									isMoneyKey(`${name}`)
										? formatMoney(value)
										: valueLabel(value),
									humanizeKeyFromTokens(`${name}`, t),
								]}
								contentStyle={{
									background: "var(--surface)",
									border: "1px solid var(--border)",
									borderRadius: 6,
									color: "var(--text)",
								}}
								labelStyle={{ color: "var(--text)" }}
							/>
							<Legend
								formatter={(value) => (
									<span className="text-[var(--muted)]">
										{humanizeKeyFromTokens(`${value}`, t)}
									</span>
								)}
							/>
							{chart.valueKeys.map((key, index) =>
								chart.isTimeSeries ? (
									<Line
										key={key}
										type="monotone"
										dataKey={key}
										stroke={CHART_COLORS[index % CHART_COLORS.length]}
										strokeWidth={2}
										dot={{ r: 2 }}
									/>
								) : (
									<Bar
										key={key}
										dataKey={key}
										fill={CHART_COLORS[index % CHART_COLORS.length]}
										radius={[4, 4, 0, 0]}
									/>
								),
							)}
						</ChartComponent>
					</ResponsiveContainer>
				</div>
			</div>
		);
	};

	const renderGenericReport = () => {
		if (detailLoading) {
			return (
				<div
					className={cn(
						PANEL_MUTED,
						"p-8 text-center text-sm text-[var(--muted)]",
					)}
				>
					{rp("states.loadingReport")}
				</div>
			);
		}
		if (detailError) {
			return (
				<div className="rounded-md border border-[color-mix(in_srgb,var(--danger)_35%,var(--border))] bg-[color-mix(in_srgb,var(--danger)_12%,var(--surface))] p-4 text-sm text-[var(--danger)]">
					{detailError}
				</div>
			);
		}
		if (!detailPayload) {
			return null;
		}

		const operationalRows =
			selectedReport.kind === "operational"
				? ((detailPayload.rows || []) as Array<Record<string, unknown>>)
				: null;
		if (operationalRows) {
			return (
				<div className="space-y-4">
					{renderChart(buildChartSection(selectedReport.key, operationalRows))}
					{renderRowsTable(operationalRows, selectedReport.columns)}
				</div>
			);
		}
		if (selectedReport.key === "repair-jobs-financial") {
			const rows = Array.isArray(detailPayload.rows)
				? (detailPayload.rows as Array<Record<string, unknown>>)
				: [];
			return (
				<div className="space-y-4">
					{renderChart(buildChartSection(selectedReport.key, rows))}
					{renderRowsTable(rows, selectedReport.columns)}
				</div>
			);
		}

		const summaryItems = flattenScalars(detailPayload).slice(0, 18);
		const tables = collectTables(detailPayload).slice(0, 4);
		return (
			<div className="space-y-4">
				{summaryItems.length > 0 ? (
					<div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
						{summaryItems.map((item) => (
							<div key={item.key} className={cn(PANEL_MUTED, "p-3")}>
								<p className="truncate text-xs text-[var(--muted)]">
									{humanizeKeyFromTokens(item.key, t)}
								</p>
								<p className="mt-2 truncate text-base font-semibold text-[var(--text)]">
									{isMoneyKey(item.key)
										? formatMoney(item.value)
										: isDateKey(item.key)
											? formatDate(item.value)
											: translateReportValue(item.value, t)}
								</p>
							</div>
						))}
					</div>
				) : null}
				{tables.length > 0 ? (
					tables.map((table) => (
						<div key={table.key} className="space-y-2">
							<h3 className="text-sm font-semibold text-[var(--text)]">
								{humanizeKeyFromTokens(table.key, t)}
							</h3>
							{renderChart(buildChartSection(table.key, table.rows))}
							{renderRowsTable(table.rows)}
						</div>
					))
				) : (
					<div
						className={cn(
							PANEL_MUTED,
							"p-8 text-center text-sm text-[var(--muted)]",
						)}
					>
						{rp("states.noRecords")}
					</div>
				)}
			</div>
		);
	};

	return (
		<div className={PAGE_SHELL} dir={isRtl ? "rtl" : "ltr"}>
			<div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
				<div>
					<p className="text-sm font-semibold text-[var(--muted)]">
						{t("nav.reports")}
					</p>
					<h1 className="text-2xl font-semibold text-[var(--text)]">
						{rp("title")}
					</h1>
					<p className="mt-1 max-w-3xl text-sm text-[var(--muted)]">
						{rp("subtitle")}
					</p>
				</div>
				<button
					type="button"
					onClick={() => {
						void loadOperationalReport();
						void loadDetailReport();
					}}
					className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-[var(--primary)] bg-[var(--primary)] px-4 text-sm font-semibold text-white hover:opacity-90"
				>
					<RefreshCw
						size={16}
						className={isLoading || detailLoading ? "animate-spin" : ""}
					/>
					{rp("actions.refresh")}
				</button>
			</div>

			<div className={cn(PANEL, "flex flex-col gap-3 p-3")}>
				<div className="flex flex-wrap gap-2">
					{datePresets.map((item) => (
						<button
							key={item.key}
							type="button"
							onClick={() => {
								setPreset(item.key);
								if (item.key !== "custom") {
									setRange(presetRange(item.key));
								}
							}}
							className={cn(
								"rounded-md border px-3 py-1 text-lg! font-semibold transition",
								preset === item.key
									? "border-[var(--primary)] bg-[var(--primary)] text-white"
									: "border-[var(--border)] bg-[var(--bg)] text-[var(--text)] hover:bg-[color-mix(in_srgb,var(--primary)_8%,var(--surface))]",
							)}
						>
							{item.label}
						</button>
					))}
				</div>
				<div className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
					<label className="flex grow items-center gap-2 text-sm text-[var(--subtle)]">
						<div className="mb-1 flex-1 flex flex-col text-nowrap items-center gap-2">
							<CalendarDays size={15} />
							<span className="text-nowrap">{t("reports.fromDate")}</span>
						</div>
						<input
							type="date"
							value={range.from}
							onChange={(event) => {
								setPreset("custom");
								setRange((current) => ({
									...current,
									from: event.target.value,
								}));
							}}
							className={CONTROL}
						/>
					</label>
					<label className="flex grow items-center gap-2 text-sm text-[var(--subtle)]">
						<div className="mb-1 flex-1 flex flex-col text-nowrap items-center gap-2">
							<CalendarDays size={15} />
							{t("reports.toDate")}
						</div>
						<input
							type="date"
							value={range.to}
							onChange={(event) => {
								setPreset("custom");
								setRange((current) => ({ ...current, to: event.target.value }));
							}}
							className={CONTROL}
						/>
					</label>
					<div className="flex items-end rounded-md border border-[var(--border)] bg-[var(--bg)] p-1">
						<button
							type="button"
							onClick={() => setViewMode("simple")}
							className={cn(
								"h-9 rounded px-4 text-sm font-semibold",
								viewMode === "simple"
									? "bg-[var(--primary)] text-white"
									: "text-[var(--subtle)] hover:bg-[color-mix(in_srgb,var(--primary)_8%,var(--surface))]",
							)}
						>
							{rp("viewModes.simple")}
						</button>
						<button
							type="button"
							onClick={() => setViewMode("details")}
							className={cn(
								"h-9 rounded px-4 text-sm font-semibold",
								viewMode === "details"
									? "bg-[var(--primary)] text-white"
									: "text-[var(--subtle)] hover:bg-[color-mix(in_srgb,var(--primary)_8%,var(--surface))]",
							)}
						>
							{rp("viewModes.details")}
						</button>
					</div>
				</div>
			</div>

			{error ? (
				<div className="rounded-md border border-[color-mix(in_srgb,var(--danger)_35%,var(--border))] bg-[color-mix(in_srgb,var(--danger)_12%,var(--surface))] p-4 text-sm text-[var(--danger)]">
					{error}
				</div>
			) : null}

			{viewMode === "simple" ? (
				<div className="space-y-6">
					{renderMetricSection(
						rp("sections.periodResult.title"),
						rp("sections.periodResult.description"),
						periodMetrics,
					)}
					{renderMetricSection(
						rp("sections.repairAccounting.title"),
						rp("sections.repairAccounting.description"),
						repairMetrics,
					)}
					{renderMetricSection(
						rp("sections.cashDebts.title"),
						rp("sections.cashDebts.description"),
						cashDebtMetrics,
					)}
					{renderMetricSection(
						rp("sections.inventoryBalance.title"),
						rp("sections.inventoryBalance.description"),
						inventoryMetrics,
					)}
					<div className="rounded-md border border-[color-mix(in_srgb,var(--warning)_35%,var(--border))] bg-[color-mix(in_srgb,var(--warning)_12%,var(--surface))] p-4 text-sm leading-6 text-[var(--text)]">
						{rp("notes.expectedStock")}
					</div>
					<div className="grid gap-4 lg:grid-cols-3">
						<div className={cn(PANEL, "p-4")}>
							<h2 className="text-base font-semibold text-[var(--text)]">
								{rp("formulas.revenue.title")}
							</h2>
							<p className="mt-3 text-sm text-[var(--muted)]">
								{rp("formulas.revenue.body")}
							</p>
						</div>
						<div className={cn(PANEL, "p-4")}>
							<h2 className="text-base font-semibold text-[var(--text)]">
								{rp("formulas.grossProfit.title")}
							</h2>
							<p className="mt-3 text-sm text-[var(--muted)]">
								{rp("formulas.grossProfit.body")}
							</p>
						</div>
						<div className={cn(PANEL, "p-4")}>
							<h2 className="text-base font-semibold text-[var(--text)]">
								{rp("formulas.netProfit.title")}
							</h2>
							<p className="mt-3 text-sm text-[var(--muted)]">
								{rp("formulas.netProfit.body")}
							</p>
						</div>
					</div>
				</div>
			) : (
				<div className="space-y-4">
					<div className={cn(PANEL, "p-3")}>
						<p className="mb-2 text-lg text-[var(--text)]">
							{rp("details.chooseGroup")}
						</p>
						<div className="grid gap-2 md:grid-cols-2 xl:grid-cols-5">
							{detailGroups.map((group) => (
								<button
									key={group.key}
									type="button"
									onClick={() => {
										setDetailGroup(group.key);
										setSelectedReportKey(group.reports[0]?.key || "");
									}}
									className={cn(
										"rounded-md border p-3 text-start transition",
										detailGroup === group.key
											? "border-[var(--primary)] bg-[var(--primary)] text-white"
											: "border-[var(--border)] bg-[var(--bg)] text-[var(--text)] hover:bg-[color-mix(in_srgb,var(--primary)_8%,var(--surface))]",
									)}
								>
									<p className="font-semibold">{group.label}</p>
									<p
										className={cn(
											"mt-1 text-xs",
											detailGroup === group.key
												? "text-white/85"
												: "text-[var(--muted)]",
										)}
									>
										{group.description}
									</p>
								</button>
							))}
						</div>
					</div>

					<div className={cn(PANEL, "p-3")}>
						<p className="mb-2 text-lg text-[var(--text)]">
							{rp("details.groupReports")}
						</p>
						<div className="flex flex-wrap gap-2">
							{activeGroup.reports.map((item) => (
								<button
									key={item.key}
									type="button"
									onClick={() => setSelectedReportKey(item.key)}
									className={cn(
										"h-9 rounded-md border px-3 text-sm font-semibold transition",
										selectedReport.key === item.key
											? "border-[var(--primary)] bg-[var(--primary)] text-white"
											: "border-[var(--border)] bg-[var(--bg)] text-[var(--subtle)] hover:bg-[color-mix(in_srgb,var(--primary)_8%,var(--surface))]",
									)}
								>
									{item.label}
								</button>
							))}
						</div>
					</div>

					<div className={cn(PANEL, "p-3")}>
						<div className="mb-4 flex items-start gap-3">
							<span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[color-mix(in_srgb,var(--primary)_14%,transparent)] text-[var(--primary)]">
								{selectedReport.kind === "audit" ? (
									<Activity size={18} />
								) : selectedReport.kind === "cashier-activity" ? (
									<Users size={18} />
								) : selectedReport.key.includes("inventory") ? (
									<Warehouse size={18} />
								) : selectedReport.key.includes("cash") ? (
									<Landmark size={18} />
								) : selectedReport.key.includes("supplier") ? (
									<Store size={18} />
								) : selectedReport.key.includes("tax") ? (
									<FileText size={18} />
								) : (
									<FileBarChart size={18} />
								)}
							</span>
							<div>
								<h2 className="text-lg font-semibold text-[var(--text)]">
									{selectedReport.label}
								</h2>
								<p className="mt-1 text-sm leading-6 text-[var(--muted)]">
									{selectedReport.description}
								</p>
							</div>
						</div>
						{selectedReport.key === "cash-flow" ||
						selectedReport.key === "cashMovements" ? (
							<div className="mb-4 rounded-md border border-[color-mix(in_srgb,var(--warning)_35%,var(--border))] bg-[color-mix(in_srgb,var(--warning)_12%,var(--surface))] p-3 text-sm text-[var(--text)]">
								{rp("notes.cashFlow")}
							</div>
						) : null}
						{selectedReport.key === "repair-jobs-financial" ? (
							<div className="mb-4 rounded-md border border-[color-mix(in_srgb,var(--primary)_35%,var(--border))] bg-[color-mix(in_srgb,var(--primary)_10%,var(--surface))] p-3 text-sm text-[var(--text)]">
								{rp("notes.repairRevenue")}
							</div>
						) : null}
						{renderGenericReport()}
					</div>
				</div>
			)}

			{isLoading ? (
				<div className="fixed bottom-4 end-4 rounded-md border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm text-[var(--text)] shadow-lg">
					{rp("states.refreshing")}
				</div>
			) : null}
		</div>
	);
}

export default memo(ReportsPage);
