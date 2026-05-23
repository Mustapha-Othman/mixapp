import {
	Activity,
	AlertTriangle,
	Banknote,
	BarChart3,
	BellRing,
	Boxes,
	CalendarClock,
	CheckCircle2,
	CircleDollarSign,
	CreditCard,
	FilePlus2,
	FileText,
	HandCoins,
	LineChart as LineChartIcon,
	PackagePlus,
	ReceiptText,
	ShoppingCart,
	TrendingDown,
	TrendingUp,
	Users,
	Wrench,
} from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
	Bar,
	BarChart,
	CartesianGrid,
	Cell,
	Line,
	LineChart,
	Pie,
	PieChart,
	ResponsiveContainer,
	Tooltip,
	XAxis,
	YAxis,
} from "recharts";
import { useShallow } from "zustand/react/shallow";
import type {
	AppConfig,
	DebtListResult,
	InventoryItem,
	Invoice,
	RepairJob,
	RepairStatus,
} from "../../types/database";
import { useLang } from "../hooks/useLang";
import { formatShortcut, QUICK_ACTION_BY_CHANNEL } from "../quickActions";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useInventoryStore } from "../stores/inventoryStore";
import { useOperationsStore } from "../stores/operationsStore";
import { useUiStore } from "../stores/uiStore";
import {
	EmptyState,
	MetricCard,
	Section,
	type DashboardIcon,
} from "./dashboard/DashboardPrimitives";

type BusinessStatusLevel = "critical" | "warning" | "healthy";
type AlertLevel = "critical" | "warning" | "info" | "success";

type DashboardFocusData = {
	activeDebts: DebtListResult | null;
	overdueDebtsOwedToMe: DebtListResult | null;
	overdueDebtsIOwe: DebtListResult | null;
	upcomingDebtsOwedToMe: DebtListResult | null;
	upcomingDebtsIOwe: DebtListResult | null;
	openRepairs: RepairJob[];
	recentInvoices: Invoice[];
};

const EMPTY_FOCUS_DATA: DashboardFocusData = {
	activeDebts: null,
	overdueDebtsOwedToMe: null,
	overdueDebtsIOwe: null,
	upcomingDebtsOwedToMe: null,
	upcomingDebtsIOwe: null,
	openRepairs: [],
	recentInvoices: [],
};

const REPAIR_STATUS_LABELS: Record<RepairStatus, { en: string; ar: string }> = {
	RECEIVED: { en: "Received", ar: "تم الاستلام" },
	DIAGNOSING: { en: "Diagnosing", ar: "قيد الفحص" },
	WAITING_PARTS: { en: "Waiting parts", ar: "بانتظار قطع" },
	IN_REPAIR: { en: "In repair", ar: "قيد الصيانة" },
	READY: { en: "Ready", ar: "جاهز للتسليم" },
	DELIVERED: { en: "Delivered", ar: "تم التسليم" },
	CANCELLED: { en: "Cancelled", ar: "ملغي" },
};

const STATUS_COLORS: Record<BusinessStatusLevel, string> = {
	critical: "#ef4444",
	warning: "#f59e0b",
	healthy: "#22c55e",
};

const PAGE_PATHS = {
	pos: "/pos",
	repairs: "/repairs",
	inventory: "/inventory",
	customers: "/customers",
	reports: "/reports",
	debts: "/debts",
	invoices: "/invoices",
} as const;

const ALERT_STYLES: Record<
	AlertLevel,
	{ icon: DashboardIcon; className: string }
> = {
	critical: {
		icon: AlertTriangle,
		className:
			"border-[#ef4444]/45 bg-[#ef4444]/10 text-[#991b1b] dark:text-[#fecaca]",
	},
	warning: {
		icon: BellRing,
		className:
			"border-[#f59e0b]/45 bg-[#f59e0b]/10 text-[#92400e] dark:text-[#fde68a]",
	},
	info: {
		icon: Activity,
		className:
			"border-[#3b82f6]/40 bg-[#3b82f6]/10 text-[#1d4ed8] dark:text-[#bfdbfe]",
	},
	success: {
		icon: CheckCircle2,
		className:
			"border-[#22c55e]/40 bg-[#22c55e]/10 text-[#166534] dark:text-[#bbf7d0]",
	},
};

const toNumber = (value: unknown, fallback = 0) => {
	const parsed = Number.parseFloat(`${value ?? ""}`);
	return Number.isFinite(parsed) ? parsed : fallback;
};

const clampPercent = (value: number) => Math.max(0, Math.min(100, value));

const sumRows = (rows: any[] | undefined, key: string) =>
	(rows || []).reduce((total, row) => total + toNumber(row?.[key], 0), 0);

const isPastDate = (value: string | null | undefined) => {
	if (!value) {
		return false;
	}
	const parsed = new Date(value);
	if (Number.isNaN(parsed.getTime())) {
		return false;
	}
	return parsed.getTime() < Date.now();
};

function DashboardPage() {
	const { uiLanguage } = useLang();
	const navigate = useNavigate();
	const text = useCallback(
		(en: string, ar: string) => (uiLanguage === "ar" ? ar : en),
		[uiLanguage],
	);
	const { dashboard, lowStockItems } = useOperationsStore(
		useShallow((state) => ({
			dashboard: state.dashboard,
			lowStockItems: state.lowStockItems,
		})),
	);
	const { setPage, setInventoryWorkspaceTab, setIsExpenseModalOpen } =
		useUiStore(
			useShallow((state) => ({
				setPage: state.setPage,
				setInventoryWorkspaceTab: state.setInventoryWorkspaceTab,
				setIsExpenseModalOpen: state.setIsExpenseModalOpen,
			})),
		);
	const setInventoryQuery = useInventoryStore(
		(state) => state.setInventoryQuery,
	);
	const {
		money,
		safeDateLabel,
		api,
		openCreateRepairModal,
		openCreateInventoryModal,
		openCreateInvoiceModal,
	} = useAppActionsStore(
		useShallow((state) => ({
			money: state.actions.money,
			safeDateLabel: state.actions.safeDateLabel,
			api: state.actions.api,
			openCreateRepairModal: state.actions.openCreateRepairModal,
			openCreateInventoryModal: state.actions.openCreateInventoryModal,
			openCreateInvoiceModal: state.actions.openCreateInvoiceModal,
		})),
	);
	const [appConfig, setAppConfig] = useState<AppConfig | null>(null);
	const [focusData, setFocusData] =
		useState<DashboardFocusData>(EMPTY_FOCUS_DATA);

	useEffect(() => {
		let active = true;
		void api.appConfig
			.get()
			.then((payload: AppConfig) => {
				if (active) {
					setAppConfig(payload);
				}
			})
			.catch(() => {
				if (active) {
					setAppConfig(null);
				}
			});
		return () => {
			active = false;
		};
	}, [api]);

	useEffect(() => {
		let active = true;
		const loadFocusData = async () => {
			const [
				activeDebts,
				overdueDebtsOwedToMe,
				overdueDebtsIOwe,
				upcomingDebtsOwedToMe,
				upcomingDebtsIOwe,
				openRepairs,
				invoices,
			] = await Promise.allSettled([
					api.debts?.getAll?.({
						scope: "ACTIVE",
						status: "OPEN",
						remainingOnly: true,
						page: 1,
						pageSize: 6,
						sortBy: "dueDate",
						sortOrder: "asc",
					}),
					api.debts?.getAll?.({
						scope: "OVERDUE",
						debtType: "OWED_TO_ME",
						remainingOnly: true,
						page: 1,
						pageSize: 1,
						sortBy: "dueDate",
						sortOrder: "asc",
					}),
					api.debts?.getAll?.({
						scope: "OVERDUE",
						debtType: "OWE",
						remainingOnly: true,
						page: 1,
						pageSize: 1,
						sortBy: "dueDate",
						sortOrder: "asc",
					}),
					api.debts?.getAll?.({
						scope: "UPCOMING",
						debtType: "OWED_TO_ME",
						upcomingDays: 7,
						remainingOnly: true,
						page: 1,
						pageSize: 1,
						sortBy: "dueDate",
						sortOrder: "asc",
					}),
					api.debts?.getAll?.({
						scope: "UPCOMING",
						debtType: "OWE",
						upcomingDays: 7,
						remainingOnly: true,
						page: 1,
						pageSize: 1,
						sortBy: "dueDate",
						sortOrder: "asc",
					}),
					api.repairs?.getAll?.({
						page: 1,
						pageSize: 8,
						sortBy: "updatedAt",
						sortOrder: "desc",
					}),
					api.invoices?.getAll?.({
						page: 1,
						pageSize: 6,
						sortBy: "createdAt",
						sortOrder: "desc",
					}),
				]);
			if (!active) {
				return;
			}
			setFocusData({
				activeDebts:
					activeDebts.status === "fulfilled" ? activeDebts.value || null : null,
				overdueDebtsOwedToMe:
					overdueDebtsOwedToMe.status === "fulfilled"
						? overdueDebtsOwedToMe.value || null
						: null,
				overdueDebtsIOwe:
					overdueDebtsIOwe.status === "fulfilled"
						? overdueDebtsIOwe.value || null
						: null,
				upcomingDebtsOwedToMe:
					upcomingDebtsOwedToMe.status === "fulfilled"
						? upcomingDebtsOwedToMe.value || null
						: null,
				upcomingDebtsIOwe:
					upcomingDebtsIOwe.status === "fulfilled"
						? upcomingDebtsIOwe.value || null
						: null,
				openRepairs:
					openRepairs.status === "fulfilled"
						? (openRepairs.value?.rows || []).filter(
								(repair: RepairJob) =>
									repair.status !== "DELIVERED" &&
									repair.status !== "CANCELLED",
							)
						: [],
				recentInvoices:
					invoices.status === "fulfilled" ? invoices.value?.rows || [] : [],
			});
		};
		void loadFocusData();
		return () => {
			active = false;
		};
	}, [api]);

	const openPage = useCallback(
		(
			page:
				| "pos"
				| "repairs"
				| "inventory"
				| "customers"
				| "reports"
				| "debts"
				| "invoices",
		) => {
			setPage(page);
			navigate(PAGE_PATHS[page]);
		},
		[navigate, setPage],
	);

	const openRefillQueue = useCallback(() => {
		setInventoryWorkspaceTab("stock");
		setInventoryQuery((prev: any) => ({
			...prev,
			page: 1,
			stockState: "REFILL",
			sortBy: "quantity",
			sortOrder: "asc",
		}));
		openPage("inventory");
	}, [openPage, setInventoryQuery, setInventoryWorkspaceTab]);

	const topRow = (dashboard as any)?.topRow;
	const middleRow = (dashboard as any)?.middleRow;
	const bottomRow = (dashboard as any)?.bottomRow;

	const derived = useMemo(() => {
		const revenueRows = Array.isArray(middleRow?.revenueThisMonthVsLastMonth)
			? middleRow.revenueThisMonthVsLastMonth
			: [];
		const expenseRows = Array.isArray(middleRow?.expensesThisMonthVsLastMonth)
			? middleRow.expensesThisMonthVsLastMonth
			: [];
		const monthRevenue = sumRows(revenueRows, "thisMonth");
		const lastMonthRevenue = sumRows(revenueRows, "lastMonth");
		const monthExpenses = sumRows(expenseRows, "thisMonth");
		const lastMonthExpenses = sumRows(expenseRows, "lastMonth");
		const monthProfit = monthRevenue - monthExpenses;
		const lastMonthProfit = lastMonthRevenue - lastMonthExpenses;
		const activeDebtsSummary = focusData.activeDebts?.summary;
		const owedToMe = toNumber(activeDebtsSummary?.totalOwedToMeRemaining, 0);
		const owe = toNumber(activeDebtsSummary?.totalOweRemaining, 0);
		const openRepairs = toNumber(topRow?.activeRepairs, 0);
		const readyRepairs = toNumber(topRow?.readyRepairsToday, 0);
		const lowStockCount = toNumber(bottomRow?.lowStockAlerts?.count, 0);
		const inventoryRetail = toNumber(
			(dashboard as any)?.totalInventoryValueRetail,
			0,
		);
		const inventoryCost = toNumber(
			(dashboard as any)?.totalInventoryValueCost,
			0,
		);
		const invoicesToday = toNumber(topRow?.todayTransactions, 0);
		const overdueRepairs = focusData.openRepairs.filter((repair) =>
			isPastDate(repair.estimatedCompletionDate),
		);
		const waitingParts = focusData.openRepairs.filter(
			(repair) => repair.status === "WAITING_PARTS",
		);

		return {
			revenueRows,
			expenseRows,
			monthRevenue,
			lastMonthRevenue,
			monthExpenses,
			lastMonthExpenses,
			monthProfit,
			lastMonthProfit,
			owedToMe,
			owe,
			openRepairs,
			readyRepairs,
			lowStockCount,
			inventoryRetail,
			inventoryCost,
			invoicesToday,
			overdueRepairs,
			waitingParts,
		};
	}, [bottomRow, dashboard, focusData, middleRow, topRow]);

	const statusRows = useMemo(() => {
		const cashPositionNow = toNumber(bottomRow?.cashPositionNow, 0);
		const outstandingRepairValue = toNumber(
			bottomRow?.outstandingRepairValue,
			0,
		);
		const lowStockRiskValue = toNumber(
			bottomRow?.lowStockAlerts?.valueAtRisk,
			0,
		);
		const cashCriticalThreshold = toNumber(
			appConfig?.dashboardCashCriticalAmount,
			0,
		);
		const cashWarningThreshold = Math.max(
			cashCriticalThreshold,
			toNumber(appConfig?.dashboardCashWarningAmount, 1000),
		);
		const outstandingCriticalThreshold = Math.max(
			0,
			toNumber(appConfig?.dashboardOutstandingRepairCriticalAmount, 25000),
		);
		const outstandingWarningThreshold = Math.min(
			outstandingCriticalThreshold,
			Math.max(
				0,
				toNumber(appConfig?.dashboardOutstandingRepairWarningAmount, 10000),
			),
		);
		const lowStockCountCriticalThreshold = Math.max(
			0,
			Math.round(toNumber(appConfig?.dashboardLowStockCountCritical, 10)),
		);
		const lowStockCountWarningThreshold = Math.min(
			lowStockCountCriticalThreshold,
			Math.max(
				0,
				Math.round(toNumber(appConfig?.dashboardLowStockCountWarning, 5)),
			),
		);
		const lowStockValueCriticalThreshold = Math.max(
			0,
			toNumber(appConfig?.dashboardLowStockValueCriticalAmount, 20000),
		);
		const lowStockValueWarningThreshold = Math.min(
			lowStockValueCriticalThreshold,
			Math.max(
				0,
				toNumber(appConfig?.dashboardLowStockValueWarningAmount, 10000),
			),
		);
		const cashLevel: BusinessStatusLevel =
			cashPositionNow < cashCriticalThreshold
				? "critical"
				: cashPositionNow < cashWarningThreshold
					? "warning"
					: "healthy";
		const outstandingLevel: BusinessStatusLevel =
			outstandingCriticalThreshold > 0 &&
			outstandingRepairValue >= outstandingCriticalThreshold
				? "critical"
				: outstandingWarningThreshold > 0 &&
						outstandingRepairValue >= outstandingWarningThreshold
					? "warning"
					: "healthy";
		const stockLevel: BusinessStatusLevel =
			(lowStockCountCriticalThreshold > 0 &&
				derived.lowStockCount >= lowStockCountCriticalThreshold) ||
			(lowStockValueCriticalThreshold > 0 &&
				lowStockRiskValue >= lowStockValueCriticalThreshold)
				? "critical"
				: (lowStockCountWarningThreshold > 0 &&
							derived.lowStockCount >= lowStockCountWarningThreshold) ||
						(lowStockValueWarningThreshold > 0 &&
							lowStockRiskValue >= lowStockValueWarningThreshold)
					? "warning"
					: "healthy";
		return [
			{
				key: "cash",
				level: cashLevel,
				title: text("Cash position", "وضع النقدية"),
				value: money(cashPositionNow),
				helper: text("Current register buffer", "رصيد الخزينة الحالي"),
			},
			{
				key: "repairs",
				level: outstandingLevel,
				title: text("Open repair value", "قيمة الصيانة المفتوحة"),
				value: money(outstandingRepairValue),
				helper: text("Undelivered repair exposure", "قيمة أجهزة لم تغلق بعد"),
			},
			{
				key: "stock",
				level: stockLevel,
				title: text("Stock alerts", "تنبيهات المخزون"),
				value: `${derived.lowStockCount}`,
				helper: `${text("Value at risk", "قيمة معرضة للخطر")} ${money(
					lowStockRiskValue,
				)}`,
			},
		].sort((left, right) => {
			const rank: Record<BusinessStatusLevel, number> = {
				critical: 0,
				warning: 1,
				healthy: 2,
			};
			return rank[left.level] - rank[right.level];
		});
	}, [appConfig, bottomRow, derived.lowStockCount, money, text]);

	const metrics = useMemo(
		() => [
			{
				title: text("Today revenue", "إيرادات اليوم"),
				value: money(toNumber(topRow?.todayRevenue, 0)),
				change: toNumber(topRow?.todayRevenueVsYesterday?.percent, 0),
				icon: CircleDollarSign,
				color: "#22c55e",
				helper: text("vs yesterday", "مقارنة بالأمس"),
			},
			{
				title: text("Month revenue", "إيرادات الشهر"),
				value: money(derived.monthRevenue),
				change:
					derived.lastMonthRevenue > 0
						? ((derived.monthRevenue - derived.lastMonthRevenue) /
								derived.lastMonthRevenue) *
							100
						: null,
				icon: TrendingUp,
				color: "#3b82f6",
				helper: text("current month", "الشهر الحالي"),
			},
			{
				title: text("Gross profit", "إجمالي الأرباح"),
				value: money(toNumber(topRow?.todayProfit, 0)),
				change: toNumber(topRow?.todayProfitMarginPercent, 0),
				icon: Banknote,
				color: "#6366f1",
				helper: text("today margin", "هامش اليوم"),
			},
			{
				title: text("Expenses", "المصروفات"),
				value: money(derived.monthExpenses),
				change:
					derived.lastMonthExpenses > 0
						? ((derived.monthExpenses - derived.lastMonthExpenses) /
								derived.lastMonthExpenses) *
							100
						: null,
				icon: CreditCard,
				color: "#f59e0b",
				helper: text("month to date", "منذ بداية الشهر"),
			},
			{
				title: text("Debts to collect", "ديون للتحصيل"),
				value: money(derived.owedToMe),
				change: null,
				icon: HandCoins,
				color: "#0ea5e9",
				helper: text("active receivables", "مستحقات نشطة"),
			},
			{
				title: text("Debts to pay", "ديون للسداد"),
				value: money(derived.owe),
				change: null,
				icon: ReceiptText,
				color: "#ef4444",
				helper: text("active payables", "التزامات نشطة"),
			},
			{
				title: text("Invoices today", "فواتير اليوم"),
				value: derived.invoicesToday,
				change: null,
				icon: FileText,
				color: "#14b8a6",
				helper: text("sales and repair payments", "بيع وصيانة"),
			},
			{
				title: text("Inventory value", "قيمة المخزون"),
				value: money(derived.inventoryRetail || derived.inventoryCost),
				change: null,
				icon: Boxes,
				color: "#8b5cf6",
				helper: text("current retail value", "قيمة البيع الحالية"),
			},
		],
		[derived, money, text, topRow],
	);

	const alerts = useMemo(() => {
		const rows: Array<{
			key: string;
			level: AlertLevel;
			title: string;
			body: string;
			actionLabel: string;
			onClick: () => void;
		}> = [];
		const overdueOwedToMeCount = toNumber(
			focusData.overdueDebtsOwedToMe?.summary?.overdueCount,
			0,
		);
		if (overdueOwedToMeCount > 0) {
			rows.push({
				key: "overdue-debts-owed-to-me",
				level: "critical",
				title: text("Overdue receivables", "ديون متأخرة لك"),
				body: `${overdueOwedToMeCount} ${text("overdue item(s)", "عنصر/عناصر متأخرة")} - ${money(
					toNumber(focusData.overdueDebtsOwedToMe?.summary?.overdueRemaining, 0),
				)}`,
				actionLabel: text("Collect", "تحصيل"),
				onClick: () => openPage("debts"),
			});
		}
		const overdueIOweCount = toNumber(
			focusData.overdueDebtsIOwe?.summary?.overdueCount,
			0,
		);
		if (overdueIOweCount > 0) {
			rows.push({
				key: "overdue-debts-i-owe",
				level: "critical",
				title: text("Overdue payables", "ديون متأخرة عليك"),
				body: `${overdueIOweCount} ${text("overdue item(s)", "عنصر/عناصر متأخرة")} - ${money(
					toNumber(focusData.overdueDebtsIOwe?.summary?.overdueRemaining, 0),
				)}`,
				actionLabel: text("Pay now", "سداد الآن"),
				onClick: () => openPage("debts"),
			});
		}
		const upcomingOwedToMeCount = toNumber(
			focusData.upcomingDebtsOwedToMe?.summary?.upcomingCount,
			0,
		);
		if (upcomingOwedToMeCount > 0) {
			rows.push({
				key: "upcoming-debts-owed-to-me",
				level: "warning",
				title: text("Receivables due soon", "ديون لك اقترب موعدها"),
				body: `${upcomingOwedToMeCount} ${text("due within 7 days", "خلال 7 أيام")} - ${money(
					toNumber(
						focusData.upcomingDebtsOwedToMe?.summary?.upcomingRemaining,
						0,
					),
				)}`,
				actionLabel: text("Review", "مراجعة"),
				onClick: () => openPage("debts"),
			});
		}
		const upcomingIOweCount = toNumber(
			focusData.upcomingDebtsIOwe?.summary?.upcomingCount,
			0,
		);
		if (upcomingIOweCount > 0) {
			rows.push({
				key: "upcoming-debts-i-owe",
				level: "warning",
				title: text("Payables due soon", "ديون عليك اقترب موعدها"),
				body: `${upcomingIOweCount} ${text("due within 7 days", "خلال 7 أيام")} - ${money(
					toNumber(
						focusData.upcomingDebtsIOwe?.summary?.upcomingRemaining,
						0,
					),
				)}`,
				actionLabel: text("Prepare payment", "تجهيز السداد"),
				onClick: () => openPage("debts"),
			});
		}
		if (derived.lowStockCount > 0) {
			rows.push({
				key: "low-stock",
				level: derived.lowStockCount > 5 ? "critical" : "warning",
				title: text("Low stock products", "منتجات قاربت على النفاد"),
				body: `${derived.lowStockCount} ${text("product(s) need restock", "منتج يحتاج إعادة تعبئة")}`,
				actionLabel: text("Refill queue", "قائمة التعبئة"),
				onClick: openRefillQueue,
			});
		}
		if (derived.overdueRepairs.length > 0) {
			rows.push({
				key: "overdue-repairs",
				level: "critical",
				title: text("Delayed repair jobs", "عمليات صيانة متأخرة"),
				body: `${derived.overdueRepairs.length} ${text("job(s) passed target date", "عملية تخطت موعدها")}`,
				actionLabel: text("Open repairs", "فتح الصيانة"),
				onClick: () => openPage("repairs"),
			});
		}
		if (derived.waitingParts.length > 0) {
			rows.push({
				key: "waiting-parts",
				level: "warning",
				title: text("Repairs waiting for parts", "صيانة بانتظار قطع غيار"),
				body: `${derived.waitingParts.length} ${text("job(s) blocked by parts", "عملية متوقفة بسبب قطع")}`,
				actionLabel: text("Open repairs", "فتح الصيانة"),
				onClick: () => openPage("repairs"),
			});
		}
		if (toNumber(topRow?.todayProfit, 0) < 0) {
			rows.push({
				key: "negative-profit",
				level: "critical",
				title: text("Negative profit today", "أرباح سالبة اليوم"),
				body: text(
					"Expenses, cost, or refunds are higher than today's revenue.",
					"المصروفات أو التكلفة أو المرتجعات أعلى من إيرادات اليوم.",
				),
				actionLabel: text("Open reports", "فتح التقارير"),
				onClick: () => openPage("reports"),
			});
		}
		if (rows.length === 0) {
			rows.push({
				key: "healthy",
				level: "success",
				title: text("No critical alerts", "لا توجد تنبيهات حرجة"),
				body: text(
					"Core finance, repairs, and stock indicators are currently stable.",
					"المؤشرات الأساسية للمالية والصيانة والمخزون مستقرة حاليًا.",
				),
				actionLabel: text("Refresh", "تحديث"),
				onClick: () => void api.dashboard?.getOverview?.(),
			});
		}
		return rows.slice(0, 6);
	}, [api, derived, focusData, money, openPage, openRefillQueue, text, topRow]);

	if (!dashboard || !topRow || !middleRow || !bottomRow) {
		return (
			<div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6 text-[var(--subtle)]">
				{text("Dashboard data is loading.", "جاري تحميل بيانات لوحة التحكم.")}
			</div>
		);
	}

	const chartTextColor = "var(--subtle)";
	const chartGridColor = "var(--border)";
	const topSelling = Array.isArray(middleRow.topSellingProductsThisWeek)
		? middleRow.topSellingProductsThisWeek
		: [];
	const recentTransactions = Array.isArray(bottomRow.recentTransactions)
		? bottomRow.recentTransactions
		: [];
	const lowStockPreview = [...(lowStockItems || [])]
		.sort(
			(left: InventoryItem, right: InventoryItem) =>
				toNumber(left.quantity, 0) - toNumber(right.quantity, 0),
		)
		.slice(0, 5);
	const repairCounts = {
		open: derived.openRepairs,
		ready: derived.readyRepairs,
		late: derived.overdueRepairs.length,
		waiting: derived.waitingParts.length,
	};
	const repairMax = Math.max(...Object.values(repairCounts), 1);
	const statusPieData = statusRows.map((row) => ({
		name: row.title,
		value: 1,
		level: row.level,
	}));

	return (
		<div
			className="space-y-5 animate-page"
			dir={uiLanguage === "ar" ? "rtl" : "ltr"}
		>
			<div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
				<div>
					<h1 className="mt-1 text-2xl font-black text-(--text)">
						{text("Business Dashboard", "لوحة التحكم الرئيسية")}
					</h1>
					<p className="mt-1 max-w-3xl text-sm text-(--subtle)">
						{text(
							"Live operational view for finance, sales, debts, repairs, stock, and activity.",
							"عرض تشغيلي مباشر للمالية والمبيعات والديون والصيانة والمخزون والنشاط.",
						)}
					</p>
				</div>
				<div className="grid grid-cols-2 gap-2 sm:flex">
					<button
						type="button"
						onClick={() => openPage("pos")}
						className="inline-flex items-center justify-center gap-2 rounded-lg bg-main px-3 py-2 text-sm! font-bold text-white shadow-sm"
					>
						<ShoppingCart className="h-4 w-4" />
						{text("New sale", "بيع جديد")}
						<kbd className="rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-black">
							{formatShortcut(
								QUICK_ACTION_BY_CHANNEL["quick-action:new-sale"].accelerator,
							)}
						</kbd>
					</button>
					<button
						type="button"
						onClick={openCreateRepairModal}
						className="inline-flex items-center justify-center gap-2 rounded-lg border border-(--border) bg-(--surface) px-3 py-2 text-sm! font-bold text-(--text)"
					>
						<Wrench className="h-4 w-4" />
						{text("Repair", "صيانة")}
						<kbd className="rounded bg-black/10 px-1.5 py-0.5 text-[10px] font-black dark:bg-white/10">
							{formatShortcut(
								QUICK_ACTION_BY_CHANNEL[
									"quick-action:new-maintenance"
								].accelerator,
							)}
						</kbd>
					</button>
				</div>
			</div>

			<div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
				{metrics.map((metric) => (
					<MetricCard key={metric.title} {...metric} />
				))}
			</div>

			<Section
				title={text("Quick actions", "إجراءات سريعة")}
				subtitle={text(
					"Fast access to common work",
					"وصول سريع للعمليات اليومية",
				)}
				icon={PackagePlus}
			>
				<div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
					{[
						{
							label: text("Sale", "بيع"),
							shortcut:
								QUICK_ACTION_BY_CHANNEL["quick-action:new-sale"].accelerator,
							icon: ShoppingCart,
							action: () => openPage("pos"),
						},
						{
							label: text("Repair", "صيانة"),
							shortcut:
								QUICK_ACTION_BY_CHANNEL[
									"quick-action:new-maintenance"
								].accelerator,
							icon: Wrench,
							action: openCreateRepairModal,
						},
						{
							label: text("Product", "منتج"),
							shortcut:
								QUICK_ACTION_BY_CHANNEL["quick-action:new-product"].accelerator,
							icon: PackagePlus,
							action: openCreateInventoryModal,
						},
						{
							label: text("Debt", "دين"),
							shortcut:
								QUICK_ACTION_BY_CHANNEL["quick-action:new-debt"].accelerator,
							icon: HandCoins,
							action: () => openPage("debts"),
						},
						{
							label: text("Customers", "عملاء"),
							icon: Users,
							action: () => openPage("customers"),
						},
						{
							label: text("Reports", "تقارير"),
							shortcut:
								QUICK_ACTION_BY_CHANNEL["quick-action:open-reports"]
									.accelerator,
							icon: BarChart3,
							action: () => openPage("reports"),
						},
						{
							label: text("Invoice", "فاتورة"),
							icon: FilePlus2,
							action: openCreateInvoiceModal,
						},
						{
							label: text("Expense", "مصروف"),
							shortcut:
								QUICK_ACTION_BY_CHANNEL["quick-action:new-expense"].accelerator,
							icon: ReceiptText,
							action: () => setIsExpenseModalOpen(true),
						},
					].map((action) => {
						const Icon = action.icon;
						return (
							<button
								type="button"
								key={action.label}
								onClick={action.action}
								className="flex min-h-20 flex-col items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3 text-center text-sm! font-bold text-[var(--text)] hover:border-[#6366f1]/50"
							>
								<Icon className="h-5 w-5 text-[#6366f1]" />
								<span>{action.label}</span>
								{"shortcut" in action && action.shortcut ? (
									<kbd className="rounded bg-black/5 px-1.5 py-0.5 text-[10px] font-black text-[var(--subtle)] dark:bg-white/10">
										{formatShortcut(action.shortcut)}
									</kbd>
								) : null}
							</button>
						);
					})}
				</div>
			</Section>

			<div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.45fr_0.9fr]">
				<Section
					title={text("Revenue analytics", "تحليلات الإيرادات")}
					subtitle={text(
						"Current month against previous month",
						"الشهر الحالي مقارنة بالسابق",
					)}
					icon={LineChartIcon}
				>
					<div className="h-72">
						<ResponsiveContainer width="100%" height="100%">
							<LineChart data={derived.revenueRows}>
								<CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} />
								<XAxis
									dataKey="day"
									tick={{ fill: chartTextColor, fontSize: 12 }}
								/>
								<YAxis
									tick={{ fill: chartTextColor, fontSize: 12 }}
									width={48}
								/>
								<Tooltip />
								<Line
									type="monotone"
									dataKey="thisMonth"
									name={text("This month", "هذا الشهر")}
									stroke="#6366f1"
									strokeWidth={3}
									dot={false}
								/>
								<Line
									type="monotone"
									dataKey="lastMonth"
									name={text("Last month", "الشهر السابق")}
									stroke="#22c55e"
									strokeWidth={2}
									dot={false}
								/>
							</LineChart>
						</ResponsiveContainer>
					</div>
				</Section>

				<Section
					title={text("Smart alerts", "التنبيهات الذكية")}
					subtitle={text("Sorted by urgency", "مرتبة حسب الأولوية")}
					icon={BellRing}
				>
					<div className="space-y-2">
						{alerts.map((alert) => {
							const AlertIcon = ALERT_STYLES[alert.level].icon;
							return (
								<button
									type="button"
									key={alert.key}
									onClick={alert.onClick}
									className={`w-full rounded-lg border p-3 text-start transition hover:-translate-y-0.5 ${ALERT_STYLES[alert.level].className}`}
								>
									<div className="flex items-start gap-3">
										<AlertIcon className="mt-0.5 h-5 w-5 shrink-0" />
										<div className="min-w-0 flex-1">
											<p className="text-sm font-black">{alert.title}</p>
											<p className="mt-1 text-xs opacity-85">{alert.body}</p>
										</div>
										<span className="shrink-0 text-xs font-bold">
											{alert.actionLabel}
										</span>
									</div>
								</button>
							);
						})}
					</div>
				</Section>
			</div>

			<div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
				<Section
					title={text("Repair overview", "ملخص الصيانة")}
					subtitle={text(
						"Open workload and delivery pressure",
						"العمل المفتوح وضغط التسليم",
					)}
					icon={Wrench}
				>
					<div className="grid grid-cols-2 gap-3">
						{[
							{
								label: text("Under repair", "تحت الصيانة"),
								value: repairCounts.open,
								color: "#6366f1",
							},
							{
								label: text("Ready", "جاهز"),
								value: repairCounts.ready,
								color: "#22c55e",
							},
							{
								label: text("Late", "متأخر"),
								value: repairCounts.late,
								color: "#ef4444",
							},
							{
								label: text("Waiting parts", "بانتظار قطع"),
								value: repairCounts.waiting,
								color: "#f59e0b",
							},
						].map((row) => (
							<div
								key={row.label}
								className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3"
							>
								<p className="text-xs text-[var(--subtle)]">{row.label}</p>
								<p className="mt-1 text-xl font-black text-[var(--text)]">
									{row.value}
								</p>
								<div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--border)]">
									<div
										className="h-full rounded-full"
										style={{
											width: `${clampPercent((row.value / repairMax) * 100)}%`,
											backgroundColor: row.color,
										}}
									/>
								</div>
							</div>
						))}
					</div>
					<div className="mt-4 space-y-2">
						{focusData.openRepairs.slice(0, 4).map((repair) => (
							<button
								type="button"
								key={repair.id}
								onClick={() => openPage("repairs")}
								className="flex w-full items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-start"
							>
								<span className="min-w-0">
									<span className="block truncate text-sm font-bold text-[var(--text)]">
										{repair.ticketNumber} - {repair.deviceBrand}{" "}
										{repair.deviceModel}
									</span>
									<span className="block truncate text-xs text-[var(--subtle)]">
										{repair.customer?.name || text("Customer", "عميل")}
									</span>
								</span>
								<span className="shrink-0 rounded-full bg-[#6366f1]/10 px-2 py-1 text-xs font-bold text-[#6366f1]">
									{REPAIR_STATUS_LABELS[repair.status]?.[uiLanguage] ||
										repair.status}
								</span>
							</button>
						))}
						{focusData.openRepairs.length < 1 ? (
							<EmptyState
								text={text(
									"No open repair sample loaded.",
									"لا توجد عينة صيانة مفتوحة.",
								)}
							/>
						) : null}
					</div>
				</Section>

				<Section
					title={text("Inventory status", "حالة المخزون")}
					subtitle={text(
						"Low stock, value, and top movers",
						"النواقص والقيمة والأعلى مبيعًا",
					)}
					icon={Boxes}
					action={
						<button
							type="button"
							onClick={openRefillQueue}
							className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs! font-bold text-[var(--text)]"
						>
							{text("Restock", "تعبئة")}
						</button>
					}
				>
					<div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3">
						<div className="flex items-center justify-between gap-3">
							<p className="text-sm font-bold text-[var(--text)]">
								{text("Current inventory value", "قيمة المخزون الحالية")}
							</p>
							<p className="text-sm font-black text-[#6366f1]">
								{money(derived.inventoryRetail || derived.inventoryCost)}
							</p>
						</div>
					</div>
					<div className="mt-3 space-y-2">
						{lowStockPreview.map((item) => (
							<button
								type="button"
								key={item.id}
								onClick={openRefillQueue}
								className="flex w-full items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-start"
							>
								<span className="min-w-0">
									<span className="block truncate text-sm font-bold text-[var(--text)]">
										{item.name}
									</span>
									<span className="block truncate text-xs text-[var(--subtle)]">
										{item.sku} - {text("Min", "حد أدنى")} {item.minQuantity}
									</span>
								</span>
								<span
									className={`shrink-0 rounded-full px-2 py-1 text-xs font-black ${
										toNumber(item.quantity, 0) <= 0
											? "bg-[#ef4444]/10 text-[#ef4444]"
											: "bg-[#f59e0b]/10 text-[#f59e0b]"
									}`}
								>
									{item.quantity}
								</span>
							</button>
						))}
						{lowStockPreview.length < 1 ? (
							<EmptyState
								text={text(
									"No low-stock products right now.",
									"لا توجد نواقص مخزون حاليًا.",
								)}
							/>
						) : null}
					</div>
				</Section>

				<Section
					title={text("Business health", "صحة العمل")}
					subtitle={text(
						"Cash, repair exposure, and stock risk",
						"النقدية ومخاطر الصيانة والمخزون",
					)}
					icon={BarChart3}
				>
					<div className="grid grid-cols-[120px_1fr] items-center gap-4">
						<div className="h-32">
							<ResponsiveContainer width="100%" height="100%">
								<PieChart>
									<Pie
										data={statusPieData}
										innerRadius={36}
										outerRadius={58}
										dataKey="value"
										stroke="none"
									>
										{statusPieData.map((entry) => (
											<Cell
												key={entry.name}
												fill={STATUS_COLORS[entry.level]}
											/>
										))}
									</Pie>
								</PieChart>
							</ResponsiveContainer>
						</div>
						<div className="space-y-2">
							{statusRows.map((row) => (
								<div
									key={row.key}
									className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-2"
								>
									<div className="flex items-center justify-between gap-2">
										<p className="truncate text-xs font-bold text-[var(--subtle)]">
											{row.title}
										</p>
										<span
											className="h-2.5 w-2.5 shrink-0 rounded-full"
											style={{ backgroundColor: STATUS_COLORS[row.level] }}
										/>
									</div>
									<p className="mt-1 truncate text-sm font-black text-[var(--text)]">
										{row.value}
									</p>
									<p className="truncate text-xs text-[var(--subtle)]">
										{row.helper}
									</p>
								</div>
							))}
						</div>
					</div>
				</Section>
			</div>

			<div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
				<Section
					title={text("Profit vs expenses", "الأرباح مقابل المصروفات")}
					subtitle={text(
						"Month-to-date operating signal",
						"مؤشر تشغيلي للشهر الحالي",
					)}
					icon={TrendingDown}
				>
					<div className="h-64">
						<ResponsiveContainer width="100%" height="100%">
							<BarChart
								data={[
									{
										name: text("Current", "الحالي"),
										profit: derived.monthProfit,
										expenses: derived.monthExpenses,
									},
									{
										name: text("Previous", "السابق"),
										profit: derived.lastMonthProfit,
										expenses: derived.lastMonthExpenses,
									},
								]}
							>
								<CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} />
								<XAxis
									dataKey="name"
									tick={{ fill: chartTextColor, fontSize: 12 }}
								/>
								<YAxis
									tick={{ fill: chartTextColor, fontSize: 12 }}
									width={48}
								/>
								<Tooltip />
								<Bar
									dataKey="profit"
									name={text("Profit", "الأرباح")}
									fill="#22c55e"
									radius={[6, 6, 0, 0]}
								/>
								<Bar
									dataKey="expenses"
									name={text("Expenses", "المصروفات")}
									fill="#f59e0b"
									radius={[6, 6, 0, 0]}
								/>
							</BarChart>
						</ResponsiveContainer>
					</div>
				</Section>

				<Section
					title={text("Top selling products", "المنتجات الأعلى مبيعًا")}
					subtitle={text(
						"Real sales data from this week",
						"بيانات بيع فعلية لهذا الأسبوع",
					)}
					icon={ShoppingCart}
				>
					<div className="space-y-2">
						{topSelling.map((row: any, index: number) => (
							<div
								key={`${row.sku}-${row.productName}`}
								className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3"
							>
								<div className="flex items-center justify-between gap-3">
									<p className="min-w-0 truncate text-sm font-black text-[var(--text)]">
										{index + 1}. {row.productName}
									</p>
									<p className="shrink-0 text-sm font-black text-[#22c55e]">
										{money(row.revenue)}
									</p>
								</div>
								<p className="mt-1 text-xs text-[var(--subtle)]">
									{row.sku} - {toNumber(row.unitsSold, 0).toFixed(0)}{" "}
									{text("units", "وحدة")}
								</p>
							</div>
						))}
						{topSelling.length < 1 ? (
							<EmptyState
								text={text(
									"No sales recorded this week.",
									"لا توجد مبيعات مسجلة هذا الأسبوع.",
								)}
							/>
						) : null}
					</div>
				</Section>

			</div>

			<div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
				<Section
					title={text("Recent activity", "النشاط الأخير")}
					subtitle={text(
						"Sales, invoices, and repair updates",
						"المبيعات والفواتير وتحديثات الصيانة",
					)}
					icon={Activity}
				>
					<div className="space-y-3">
						{[
							...recentTransactions.map((row: any) => ({
								key: `sale-${row.saleId}`,
								icon: ShoppingCart,
								color: "#22c55e",
								title: `${row.saleNumber} - ${row.customerName}`,
								meta: `${row.cashierName} - ${money(row.amount)} - ${safeDateLabel(row.paidAt)}`,
								action: () => openPage("pos"),
							})),
							...focusData.recentInvoices.slice(0, 4).map((invoice) => ({
								key: `invoice-${invoice.id}`,
								icon: FileText,
								color: "#3b82f6",
								title: `${invoice.invoiceNumber} - ${invoice.customer?.name || text("Customer", "عميل")}`,
								meta: `${invoice.status} - ${money(invoice.total)} - ${safeDateLabel(invoice.createdAt)}`,
								action: () => openPage("invoices"),
							})),
							...focusData.openRepairs.slice(0, 4).map((repair) => ({
								key: `repair-${repair.id}`,
								icon: Wrench,
								color: "#f59e0b",
								title: `${repair.ticketNumber} - ${repair.deviceBrand} ${repair.deviceModel}`,
								meta: `${repair.customer?.name || text("Customer", "عميل")} - ${safeDateLabel(repair.updatedAt)}`,
								action: () => openPage("repairs"),
							})),
						]
							.slice(0, 8)
							.map((activity) => {
								const Icon = activity.icon;
								return (
									<button
										type="button"
										key={activity.key}
										onClick={activity.action}
										className="flex w-full items-start gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3 text-start"
									>
										<span
											className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
											style={{
												backgroundColor: `${activity.color}1a`,
												color: activity.color,
											}}
										>
											<Icon className="h-4 w-4" />
										</span>
										<span className="min-w-0">
											<span className="block truncate text-sm font-black text-[var(--text)]">
												{activity.title}
											</span>
											<span className="block truncate text-xs text-[var(--subtle)]">
												{activity.meta}
											</span>
										</span>
									</button>
								);
							})}
						{recentTransactions.length +
							focusData.recentInvoices.length +
							focusData.openRepairs.length <
						1 ? (
							<EmptyState
								text={text("No recent activity found.", "لا يوجد نشاط حديث.")}
							/>
						) : null}
					</div>
				</Section>

				<Section
					title={text("Collections and debts", "التحصيلات والمديونيات")}
					subtitle={text(
						"Receivables, payables, and due pressure",
						"المستحقات والالتزامات ومواعيدها",
					)}
					icon={CalendarClock}
				>
					<div className="grid grid-cols-2 gap-3">
						<div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3">
							<p className="text-xs text-[var(--subtle)]">
								{text("To collect", "للتحصيل")}
							</p>
							<p className="mt-1 text-xl font-black text-[#22c55e]">
								{money(derived.owedToMe)}
							</p>
						</div>
						<div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3">
							<p className="text-xs text-[var(--subtle)]">
								{text("To pay", "للسداد")}
							</p>
							<p className="mt-1 text-xl font-black text-[#ef4444]">
								{money(derived.owe)}
							</p>
						</div>
					</div>
					<div className="mt-3 space-y-2">
						{(focusData.activeDebts?.rows || []).slice(0, 5).map((debt) => (
							<button
								type="button"
								key={debt.id}
								onClick={() => openPage("debts")}
								className="flex w-full items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-start"
							>
								<span className="min-w-0">
									<span className="block truncate text-sm font-bold text-[var(--text)]">
										{debt.title}
									</span>
									<span className="block truncate text-xs text-[var(--subtle)]">
										{debt.personName} - {safeDateLabel(debt.dueDate)}
									</span>
								</span>
								<span className="shrink-0 text-sm font-black text-[var(--text)]">
									{money(debt.remainingAmount)}
								</span>
							</button>
						))}
						{(focusData.activeDebts?.rows || []).length < 1 ? (
							<EmptyState
								text={text("No active debts found.", "لا توجد ديون نشطة.")}
							/>
						) : null}
					</div>
				</Section>
			</div>
		</div>
	);
}

export default memo(DashboardPage);
