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
import { useLang } from "../hooks/useLang";
import { useAppActionsStore } from "../stores/appActionsStore";

type DatePreset = "today" | "yesterday" | "week" | "month" | "year" | "custom";
type ViewMode = "simple" | "details";
type MetricTone = "green" | "red" | "amber" | "blue" | "neutral";
type DetailGroupKey = "profit" | "cash" | "inventory" | "suppliers" | "activity";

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
		return { from: toIsoDate(startOfMonth(now)), to: toIsoDate(endOfMonth(now)) };
	}
	if (preset === "year") {
		return { from: toIsoDate(startOfYear(now)), to: toIsoDate(endOfYear(now)) };
	}
	return { from: toIsoDate(startOfDay(now)), to: toIsoDate(endOfDay(now)) };
};

const uiText = (language: string, en: string, ar: string) =>
	language === "ar" ? ar : en;

const toneClasses: Record<MetricTone, string> = {
	green: "border-emerald-500/30 bg-emerald-500/10",
	red: "border-red-500/30 bg-red-500/10",
	amber: "border-amber-500/30 bg-amber-500/10",
	blue: "border-sky-500/30 bg-sky-500/10",
	neutral: "border-[#2d2d36] bg-[#18181f]",
};

const iconClasses: Record<MetricTone, string> = {
	green: "bg-emerald-500/15 text-emerald-300",
	red: "bg-red-500/15 text-red-300",
	amber: "bg-amber-500/15 text-amber-300",
	blue: "bg-sky-500/15 text-sky-300",
	neutral: "bg-[#252530] text-[#c7c7d1]",
};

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

const isDateKey = (key: string) => /(date|time|at|timestamp|dueDate)/i.test(key);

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
		for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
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
	for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
		collectTables(nested, prefix ? `${prefix}.${key}` : key, output);
	}
	return output;
};

function ReportsPage() {
	const { uiLanguage } = useLang();
	const isRtl = uiLanguage === "ar";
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
	const [selectedReportKey, setSelectedReportKey] = useState("income-statement");
	const [detailPayload, setDetailPayload] = useState<Record<string, unknown> | null>(
		null,
	);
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
			setError(
				uiText(
					uiLanguage,
					"Operational report API is not available.",
					"خدمة التقرير التشغيلي غير متاحة.",
				),
			);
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
					? err.message
					: uiText(uiLanguage, "Could not load reports.", "تعذر تحميل التقارير.");
			setError(message);
			addToast?.("error", message);
		} finally {
			setIsLoading(false);
		}
	}, [addToast, api, range.from, range.to, uiLanguage]);

	useEffect(() => {
		void loadOperationalReport();
	}, [loadOperationalReport]);

	const operationalColumns = useMemo<Record<string, DetailColumn[]>>(
		() => ({
			salesInvoices: [
				{ key: "invoiceNumber", label: uiText(uiLanguage, "Invoice", "رقم الفاتورة") },
				{ key: "date", label: uiText(uiLanguage, "Date", "التاريخ"), date: true },
				{ key: "customer", label: uiText(uiLanguage, "Customer", "العميل") },
				{ key: "paymentType", label: uiText(uiLanguage, "Payment", "نوع الدفع") },
				{ key: "total", label: uiText(uiLanguage, "Total", "الإجمالي"), money: true },
				{ key: "paid", label: uiText(uiLanguage, "Paid", "المدفوع"), money: true },
				{ key: "remaining", label: uiText(uiLanguage, "Due", "المتبقي"), money: true },
				{ key: "expectedProfit", label: uiText(uiLanguage, "Profit", "الربح"), money: true },
				{ key: "returnedAmount", label: uiText(uiLanguage, "Returned", "المرتجع"), money: true },
			],
			returns: [
				{ key: "saleNumber", label: uiText(uiLanguage, "Invoice", "الفاتورة") },
				{ key: "date", label: uiText(uiLanguage, "Date", "التاريخ"), date: true },
				{ key: "product", label: uiText(uiLanguage, "Product", "المنتج") },
				{ key: "quantity", label: uiText(uiLanguage, "Qty", "الكمية") },
				{ key: "returnValue", label: uiText(uiLanguage, "Return value", "قيمة المرتجع"), money: true },
				{ key: "returnedCost", label: uiText(uiLanguage, "Returned cost", "تكلفة المرتجع"), money: true },
				{ key: "profitImpact", label: uiText(uiLanguage, "Profit impact", "تأثير الربح"), money: true },
				{ key: "cashRefund", label: uiText(uiLanguage, "Cash refund", "مبلغ مردود"), money: true },
				{ key: "debtReduction", label: uiText(uiLanguage, "Debt reduction", "تخفيض دين"), money: true },
			],
			inventoryMovements: [
				{ key: "date", label: uiText(uiLanguage, "Date", "التاريخ"), date: true },
				{ key: "product", label: uiText(uiLanguage, "Product", "المنتج") },
				{ key: "movementType", label: uiText(uiLanguage, "Movement", "نوع الحركة") },
				{ key: "delta", label: uiText(uiLanguage, "Change", "التغير") },
				{ key: "unitCost", label: uiText(uiLanguage, "Unit cost", "تكلفة الوحدة"), money: true },
				{ key: "affectedValue", label: uiText(uiLanguage, "Value", "القيمة المتأثرة"), money: true },
			],
			cashMovements: [
				{ key: "date", label: uiText(uiLanguage, "Date", "التاريخ"), date: true },
				{ key: "direction", label: uiText(uiLanguage, "Direction", "الاتجاه") },
				{ key: "source", label: uiText(uiLanguage, "Source", "المصدر") },
				{ key: "method", label: uiText(uiLanguage, "Method", "الطريقة") },
				{ key: "amount", label: uiText(uiLanguage, "Amount", "القيمة"), money: true },
				{ key: "reference", label: uiText(uiLanguage, "Reference", "المرجع") },
			],
			repairJobsFinancial: [
				{ key: "invoiceNumber", label: uiText(uiLanguage, "Invoice", "رقم الفاتورة") },
				{ key: "invoiceDate", label: uiText(uiLanguage, "Date", "التاريخ"), date: true },
				{ key: "customer", label: uiText(uiLanguage, "Customer", "العميل") },
				{ key: "device", label: uiText(uiLanguage, "Device", "الجهاز") },
				{ key: "status", label: uiText(uiLanguage, "Repair status", "حالة الصيانة") },
				{ key: "totalCharged", label: uiText(uiLanguage, "Invoice total", "إجمالي الفاتورة"), money: true },
				{ key: "partsUsed", label: uiText(uiLanguage, "Parts used", "قطع الغيار المستخدمة") },
				{ key: "partsSales", label: uiText(uiLanguage, "Parts sale price", "سعر بيع القطع"), money: true },
				{ key: "partsCost", label: uiText(uiLanguage, "Parts cost", "تكلفة القطع"), money: true },
				{ key: "partsProfit", label: uiText(uiLanguage, "Parts profit", "ربح القطع"), money: true },
				{ key: "laborCharge", label: uiText(uiLanguage, "Labor profit", "ربح المصنعية"), money: true },
				{ key: "profit", label: uiText(uiLanguage, "Invoice profit", "إجمالي ربح الفاتورة"), money: true },
				{ key: "paymentMethod", label: uiText(uiLanguage, "Payment", "طريقة الدفع") },
				{ key: "amountPaid", label: uiText(uiLanguage, "Paid", "المدفوع"), money: true },
				{ key: "amountDue", label: uiText(uiLanguage, "Remaining", "المتبقي"), money: true },
			],
		}),
		[uiLanguage],
	);

	const detailGroups = useMemo<DetailGroup[]>(
		() => [
			{
				key: "profit",
				label: uiText(uiLanguage, "Sales and profit", "تقارير الأرباح والمبيعات"),
				description: uiText(
					uiLanguage,
					"These reports explain revenue, cost, profit, customer revenue and taxes.",
					"هذه التقارير توضّح الإيراد والتكلفة والربح وإيراد العملاء والضرائب.",
				),
				reports: [
					{
						key: "income-statement",
						label: uiText(uiLanguage, "Income statement", "بيان الدخل"),
						description: uiText(
							uiLanguage,
							"Shows sales after discounts and returns, then COGS, gross profit, expenses and net profit.",
							"يوضح المبيعات بعد الخصومات والمرتجعات، ثم تكلفة البضاعة، ثم الربح، ثم المصروفات، ثم صافي الربح.",
						),
						kind: "report",
					},
					{
						key: "repair-jobs-financial",
						label: uiText(uiLanguage, "Repair reports", "تقارير الصيانة"),
						description: uiText(
							uiLanguage,
							"Shows repair invoices, parts sale price, parts cost, labor, paid amount, remaining balance and invoice profit.",
							"يعرض فواتير الصيانة وسعر بيع القطع وتكلفتها والمصنعية والمدفوع والمتبقي وربح كل فاتورة.",
						),
						kind: "report",
						columns: operationalColumns.repairJobsFinancial,
					},
					{
						key: "customer-revenue",
						label: uiText(uiLanguage, "Customer revenue", "إيراد العملاء"),
						description: uiText(
							uiLanguage,
							"Shows customer sales and activity. Debt collection should not be read as new revenue.",
							"يوضح مبيعات العملاء ونشاطهم. تحصيل الدين لا يُقرأ كإيراد جديد.",
						),
						kind: "report",
					},
					{
						key: "product-performance",
						label: uiText(uiLanguage, "Product performance", "أداء المنتج"),
						description: uiText(
							uiLanguage,
							"Shows products by sales, profit, margin and stock position.",
							"يوضح المنتجات من حيث البيع والربح والهامش وحالة المخزون.",
						),
						kind: "report",
					},
					{
						key: "tax-report",
						label: uiText(uiLanguage, "Taxes", "الضرائب"),
						description: uiText(
							uiLanguage,
							"Shows taxable sales and tax collected for the selected period.",
							"يوضح المبيعات الخاضعة للضريبة والضريبة المحصلة خلال الفترة.",
						),
						kind: "report",
					},
					{
						key: "salesInvoices",
						label: uiText(uiLanguage, "Sales invoice details", "تفاصيل فواتير البيع"),
						description: uiText(
							uiLanguage,
							"Shows invoices, payment type, paid amount, remaining balance, returns and expected profit.",
							"يعرض الفواتير ونوع الدفع والمدفوع والمتبقي والمرتجع والربح المتوقع.",
						),
						kind: "operational",
						operationalKey: "salesInvoices",
						columns: operationalColumns.salesInvoices,
					},
					{
						key: "returns",
						label: uiText(uiLanguage, "Returns impact", "تأثير المرتجعات"),
						description: uiText(
							uiLanguage,
							"Shows returned products and their impact on revenue, cost, profit, cash refund and debt reduction.",
							"يعرض المنتجات المرتجعة وتأثيرها على الإيراد والتكلفة والربح ورد الكاش أو تخفيض الدين.",
						),
						kind: "operational",
						operationalKey: "returns",
						columns: operationalColumns.returns,
					},
				],
			},
			{
				key: "cash",
				label: uiText(uiLanguage, "Cash and drawer", "تقارير النقد والخزنة"),
				description: uiText(
					uiLanguage,
					"These reports explain actual cash movement separately from revenue and profit.",
					"هذه التقارير توضّح حركة النقد الفعلية منفصلة عن الإيراد والربح.",
				),
				reports: [
					{
						key: "cash-flow",
						label: uiText(uiLanguage, "Cash flow", "التدفق النقدي"),
						description: uiText(
							uiLanguage,
							"Shows actual cash entering and leaving. It is not the same as revenue.",
							"يوضح النقد الداخل والخارج فعليًا، وليس نفس الإيرادات.",
						),
						kind: "report",
					},
					{
						key: "cashier-shift",
						label: uiText(uiLanguage, "Cashier", "الكاشير"),
						description: uiText(
							uiLanguage,
							"Shows cashier shift totals, collections, returns and drawer differences.",
							"يوضح إجماليات وردية الكاشير والتحصيلات والمرتجعات وفروق الخزنة.",
						),
						kind: "report",
					},
					{
						key: "cashier-activity",
						label: uiText(uiLanguage, "Cashier activity", "نشاط الكاشير"),
						description: uiText(
							uiLanguage,
							"Shows detailed cashier actions and operational activity.",
							"يوضح عمليات الكاشير ونشاطه التفصيلي داخل النظام.",
						),
						kind: "cashier-activity",
					},
					{
						key: "cashMovements",
						label: uiText(uiLanguage, "Cash movements ledger", "دفتر حركة الخزنة"),
						description: uiText(
							uiLanguage,
							"Shows cash sales, debt collections, customer refunds, expenses and other cash movements.",
							"يعرض المبيعات النقدية وتحصيل الديون ورد المبالغ والمصروفات وحركات الخزنة.",
						),
						kind: "operational",
						operationalKey: "cashMovements",
						columns: operationalColumns.cashMovements,
					},
				],
			},
			{
				key: "inventory",
				label: uiText(uiLanguage, "Inventory", "تقارير المخزون"),
				description: uiText(
					uiLanguage,
					"These reports explain stock value, stock movement and product performance.",
					"هذه التقارير توضّح قيمة المخزون وحركته وأداء المنتجات.",
				),
				reports: [
					{
						key: "inventory-valuation",
						label: uiText(uiLanguage, "Inventory valuation", "تقييم المخزون"),
						description: uiText(
							uiLanguage,
							"Shows current stock value by cost and expected sale value. This is not realized profit.",
							"يوضح قيمة البضاعة الموجودة بالتكلفة وسعر البيع المتوقع. هذا ليس ربحًا محققًا.",
						),
						kind: "report",
					},
					{
						key: "inventoryMovements",
						label: uiText(uiLanguage, "Stock movement", "حركة المخزون"),
						description: uiText(
							uiLanguage,
							"Shows purchase, sale, return and manual stock movements recorded by the system.",
							"يعرض حركات الشراء والبيع والمرتجع والتعديل اليدوي المسجلة في النظام.",
						),
						kind: "operational",
						operationalKey: "inventoryMovements",
						columns: operationalColumns.inventoryMovements,
					},
					{
						key: "product-performance",
						label: uiText(uiLanguage, "Product performance", "أداء المنتج"),
						description: uiText(
							uiLanguage,
							"Shows the most important product sales, profit and margin signals.",
							"يوضح أهم مؤشرات بيع وربح وهامش المنتجات.",
						),
						kind: "report",
					},
				],
			},
			{
				key: "suppliers",
				label: uiText(uiLanguage, "Suppliers", "تقارير الموردين"),
				description: uiText(
					uiLanguage,
					"These reports explain purchasing, paid amounts and balances due to suppliers.",
					"هذه التقارير توضّح المشتريات والمدفوع والمتبقي للموردين.",
				),
				reports: [
					{
						key: "supplier-purchasing",
						label: uiText(uiLanguage, "Supplier purchasing", "شراء الموردين"),
						description: uiText(
							uiLanguage,
							"Shows purchase orders, products, purchase cost, paid and remaining amounts.",
							"يوضح فواتير الشراء والمنتجات وتكلفة الشراء والمدفوع والمتبقي.",
						),
						kind: "report",
					},
					{
						key: "supplier-debits",
						label: uiText(uiLanguage, "Supplier debts", "ديون الموردين"),
						description: uiText(
							uiLanguage,
							"Shows amounts that still need to be paid to suppliers.",
							"يوضح المبالغ التي يجب دفعها للموردين.",
						),
						kind: "report",
					},
				],
			},
			{
				key: "activity",
				label: uiText(uiLanguage, "Follow-up and activity", "تقارير المتابعة والنشاط"),
				description: uiText(
					uiLanguage,
					"These reports explain what happened inside the system and who did it.",
					"هذه التقارير توضّح ما حدث داخل النظام ومن قام به.",
				),
				reports: [
					{
						key: "audit-log",
						label: uiText(uiLanguage, "Activity log", "سجل النشاط"),
						description: uiText(
							uiLanguage,
							"Shows system actions, users, modules and related records.",
							"يوضح الحركات التي حدثت داخل النظام والمستخدمين والأقسام والسجلات المرتبطة.",
						),
						kind: "audit",
					},
					{
						key: "cashier-activity",
						label: uiText(uiLanguage, "Cashier activity", "نشاط الكاشير"),
						description: uiText(
							uiLanguage,
							"Shows cashier operational activity in detail.",
							"يوضح عمليات الكاشير بالتفصيل.",
						),
						kind: "cashier-activity",
					},
				],
			},
		],
		[operationalColumns, uiLanguage],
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
			const payload = { startDate: range.from, endDate: range.to, from: range.from, to: range.to };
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
			const reportLoaders: Record<string, () => Promise<Record<string, unknown>>> = {
				"income-statement": () => reportsApi.getIncomeStatement(payload),
				"cash-flow": () => reportsApi.getCashFlow(payload),
				"product-performance": () => reportsApi.getProductPerformance(payload),
				"tax-report": () => reportsApi.getTaxReport(payload),
				"inventory-valuation": () => reportsApi.getInventoryValuation(payload),
				"supplier-purchasing": () => reportsApi.getSupplierPurchasing(payload),
				"supplier-debits": () => reportsApi.getSupplierDebits(payload),
				"customer-revenue": () => reportsApi.getCustomerRevenue(payload),
				"cashier-shift": () => reportsApi.getCashierShift(payload),
				"repair-jobs-financial": () => reportsApi.getRepairJobsFinancial(payload),
			};
			const loader = reportLoaders[selectedReport.key];
			if (!loader) {
				throw new Error("Unsupported report");
			}
			setDetailPayload(await loader());
		} catch (err) {
			const message =
				err instanceof Error
					? err.message
					: uiText(uiLanguage, "Could not load report.", "تعذر تحميل التقرير.");
			setDetailError(message);
		} finally {
			setDetailLoading(false);
		}
	}, [
		api,
		range.from,
		range.to,
		selectedReport,
		uiLanguage,
		viewMode,
	]);

	useEffect(() => {
		void loadDetailReport();
	}, [loadDetailReport]);

	const summary = report.summary || {};
	const periodMetrics = useMemo<MetricCard[]>(
		() => [
			{
				key: "grossSales",
				title: uiText(uiLanguage, "Total sales", "إجمالي المبيعات"),
				help: uiText(uiLanguage, "Sales invoice value before returns.", "قيمة فواتير البيع قبل خصم المرتجعات."),
				value: summary.grossSales,
				tone: "blue",
				icon: ShoppingBag,
			},
			{
				key: "discounts",
				title: uiText(uiLanguage, "Discounts", "الخصومات"),
				help: uiText(uiLanguage, "Discounts applied to sales invoices.", "إجمالي الخصومات على فواتير البيع."),
				value: summary.discounts,
				tone: "amber",
				icon: TrendingDown,
			},
			{
				key: "returns",
				title: uiText(uiLanguage, "Returns", "المرتجعات"),
				help: uiText(uiLanguage, "Returned product value in this period.", "قيمة المنتجات المرتجعة خلال الفترة."),
				value: summary.returns,
				tone: "red",
				icon: RotateCcw,
			},
			{
				key: "netRevenue",
				title: uiText(uiLanguage, "Net revenue", "صافي الإيرادات"),
				help: uiText(uiLanguage, "Sales minus discounts and returns. Expenses are not deducted here.", "المبيعات ناقص الخصومات والمرتجعات فقط. المصروفات لا تخصم هنا."),
				value: summary.netRevenue,
				tone: "green",
				icon: CircleDollarSign,
			},
			{
				key: "netCogs",
				title: uiText(uiLanguage, "Cost of goods sold", "تكلفة البضاعة المباعة"),
				help: uiText(uiLanguage, "Cost of products actually sold after returns.", "تكلفة المنتجات المباعة فعليًا بعد المرتجعات."),
				value: summary.netCogs,
				tone: "neutral",
				icon: Boxes,
			},
			{
				key: "grossProfit",
				title: uiText(uiLanguage, "Gross profit", "مجمل الربح"),
				help: uiText(uiLanguage, "Net revenue minus cost of goods sold.", "صافي الإيرادات ناقص تكلفة البضاعة المباعة."),
				value: summary.grossProfit,
				tone: toNumber(summary.grossProfit, 0) >= 0 ? "green" : "red",
				icon: TrendingUp,
			},
			{
				key: "expenses",
				title: uiText(uiLanguage, "Expenses", "المصروفات"),
				help: uiText(uiLanguage, "Expenses reduce final profit, not revenue.", "المصروفات تخصم من الربح النهائي وليس من الإيرادات."),
				value: summary.expenses,
				tone: "red",
				icon: Receipt,
			},
			{
				key: "netProfit",
				title: uiText(uiLanguage, "Final net profit", "صافي الربح النهائي"),
				help: uiText(uiLanguage, "Gross profit minus expenses.", "مجمل الربح ناقص المصروفات."),
				value: summary.netProfit,
				tone: toNumber(summary.netProfit, 0) >= 0 ? "green" : "red",
				icon: Banknote,
			},
		],
		[summary, uiLanguage],
	);

	const cashDebtMetrics = useMemo<MetricCard[]>(
		() => [
			{
				key: "cashIn",
				title: uiText(uiLanguage, "Actual cash in", "النقد الداخل فعليًا"),
				help: uiText(uiLanguage, "Cash collected in the selected period.", "النقد المحصل فعليًا خلال الفترة."),
				value: summary.cashIn,
				tone: "green",
				icon: ArrowDownLeft,
			},
			{
				key: "cashOut",
				title: uiText(uiLanguage, "Actual cash out", "النقد الخارج فعليًا"),
				help: uiText(uiLanguage, "Cash refunds, expenses and supplier payments.", "رد مبالغ ومصروفات ومدفوعات موردين."),
				value: summary.cashOut,
				tone: "red",
				icon: ArrowUpRight,
			},
			{
				key: "cashFlow",
				title: uiText(uiLanguage, "Net cash movement", "صافي حركة الخزنة"),
				help: uiText(uiLanguage, "Actual cash in minus cash out. This is not revenue.", "النقد الداخل ناقص الخارج فعليًا. هذا ليس الإيرادات."),
				value: summary.cashFlow,
				tone: toNumber(summary.cashFlow, 0) >= 0 ? "green" : "red",
				icon: Landmark,
			},
			{
				key: "customerReceivables",
				title: uiText(uiLanguage, "Customer receivables", "مديونيات العملاء"),
				help: uiText(uiLanguage, "Remaining amounts owed by customers.", "المبالغ المتبقية المستحقة على العملاء."),
				value: summary.customerReceivables,
				tone: "amber",
				icon: WalletCards,
			},
			{
				key: "supplierDebts",
				title: uiText(uiLanguage, "Supplier debts", "ديون الموردين"),
				help: uiText(uiLanguage, "Amounts still owed to suppliers.", "المبالغ المتبقية المستحقة للموردين."),
				value: summary.totalSupplierDebts,
				tone: "amber",
				icon: CreditCard,
			},
		],
		[summary, uiLanguage],
	);

	const repairMetrics = useMemo<MetricCard[]>(
		() => [
			{
				key: "salesRevenue",
				title: uiText(uiLanguage, "Sales revenue", "إيرادات المبيعات"),
				help: uiText(uiLanguage, "Sales revenue after discounts and returns.", "إيرادات البيع بعد الخصومات والمرتجعات."),
				value: summary.salesRevenue,
				tone: "blue",
				icon: ShoppingBag,
			},
			{
				key: "serviceRevenue",
				title: uiText(uiLanguage, "Repair revenue", "إيرادات الصيانة"),
				help: uiText(uiLanguage, "Total repair invoice value in the selected period.", "إجمالي فواتير الصيانة خلال الفترة المحددة."),
				value: summary.serviceRevenue,
				tone: "green",
				icon: Wrench,
			},
			{
				key: "totalRevenue",
				title: uiText(uiLanguage, "Total revenue", "إجمالي الإيرادات"),
				help: uiText(uiLanguage, "Sales revenue plus repair revenue, without adding profit again.", "إيرادات البيع زائد إيرادات الصيانة بدون إضافة الربح مرة أخرى."),
				value: summary.totalRevenue,
				tone: "green",
				icon: CircleDollarSign,
			},
			{
				key: "repairPartsCost",
				title: uiText(uiLanguage, "Repair parts cost", "تكلفة قطع غيار الصيانة"),
				help: uiText(uiLanguage, "Inventory cost of parts used in repair jobs.", "تكلفة المخزون للقطع المستخدمة في الصيانة."),
				value: summary.repairPartsCost,
				tone: "neutral",
				icon: Boxes,
			},
			{
				key: "repairPartsProfit",
				title: uiText(uiLanguage, "Repair parts profit", "ربح قطع الغيار في الصيانة"),
				help: uiText(uiLanguage, "Parts sale price minus parts inventory cost.", "سعر بيع القطع ناقص تكلفة القطع من المخزون."),
				value: summary.repairPartsProfit,
				tone: toNumber(summary.repairPartsProfit, 0) >= 0 ? "green" : "red",
				icon: TrendingUp,
			},
			{
				key: "repairLaborProfit",
				title: uiText(uiLanguage, "Labor profit", "ربح المصنعية / العمولة"),
				help: uiText(uiLanguage, "Repair invoice value left after the parts sale price.", "قيمة المصنعية داخل فاتورة الصيانة بعد فصل سعر القطع."),
				value: summary.repairLaborProfit,
				tone: "green",
				icon: Banknote,
			},
			{
				key: "totalRepairProfit",
				title: uiText(uiLanguage, "Total repair profit", "إجمالي ربح الصيانة"),
				help: uiText(uiLanguage, "Repair revenue minus cost of parts used.", "إيرادات الصيانة ناقص تكلفة قطع الغيار المستخدمة."),
				value: summary.totalRepairProfit,
				tone: toNumber(summary.totalRepairProfit, 0) >= 0 ? "green" : "red",
				icon: Wrench,
			},
			{
				key: "netProfit",
				title: uiText(uiLanguage, "Final net profit", "صافي الربح النهائي"),
				help: uiText(uiLanguage, "Gross profit minus expenses.", "مجمل الربح ناقص المصروفات."),
				value: summary.netProfit,
				tone: toNumber(summary.netProfit, 0) >= 0 ? "green" : "red",
				icon: Banknote,
			},
		],
		[summary, uiLanguage],
	);

	const inventoryMetrics = useMemo<MetricCard[]>(
		() => [
			{
				key: "stockCostValue",
				title: uiText(uiLanguage, "Stock cost value", "قيمة البضاعة في المخزن"),
				help: uiText(uiLanguage, "Capital currently tied in stock: quantity x unit cost.", "رأس المال الموجود في المخزون: الكمية الحالية × تكلفة الوحدة."),
				value: summary.stockCostValue,
				tone: "blue",
				icon: Warehouse,
			},
			{
				key: "expectedSaleValue",
				title: uiText(uiLanguage, "Expected sale value", "القيمة المتوقعة بعد البيع"),
				help: uiText(uiLanguage, "Expected value if all current stock is sold. It is not current revenue.", "قيمة متوقعة لو تم بيع كل المخزون. ليست إيرادًا حاليًا."),
				value: summary.expectedSaleValue,
				tone: "neutral",
				icon: Store,
			},
			{
				key: "expectedInventoryProfit",
				title: uiText(uiLanguage, "Expected stock profit", "الربح المتوقع من المخزون"),
				help: uiText(uiLanguage, "Potential profit from stock, not realized profit.", "ربح محتمل من البضاعة الموجودة وليس ربحًا فعليًا."),
				value: summary.expectedInventoryProfit,
				tone: "green",
				icon: PackageSearch,
			},
		],
		[summary, uiLanguage],
	);

	const datePresets: Array<{ key: DatePreset; label: string }> = [
		{ key: "today", label: uiText(uiLanguage, "Today", "اليوم") },
		{ key: "yesterday", label: uiText(uiLanguage, "Yesterday", "أمس") },
		{ key: "week", label: uiText(uiLanguage, "This week", "هذا الأسبوع") },
		{ key: "month", label: uiText(uiLanguage, "This month", "هذا الشهر") },
		{ key: "year", label: uiText(uiLanguage, "This year", "هذه السنة") },
		{ key: "custom", label: uiText(uiLanguage, "Custom", "فترة مخصصة") },
	];

	const renderMetricSection = (
		title: string,
		description: string,
		metrics: MetricCard[],
	) => (
		<section className="space-y-3">
			<div>
				<h2 className="text-lg font-semibold text-[#f1f1f3]">{title}</h2>
				<p className="mt-1 text-sm text-[#9ca3af]">{description}</p>
			</div>
			<div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
				{metrics.map((metric) => {
					const Icon = metric.icon;
					return (
						<div
							key={metric.key}
							className={`rounded-md border p-4 ${toneClasses[metric.tone]}`}
							title={metric.help}
						>
							<div className="flex items-start justify-between gap-3">
								<div className="min-w-0">
									<p className="text-sm text-[#c7c7d1]">{metric.title}</p>
									<p className="mt-2 text-2xl font-semibold text-[#f1f1f3]">
										{formatMoney(metric.value)}
									</p>
								</div>
								<span
									className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-md ${iconClasses[metric.tone]}`}
								>
									<Icon size={19} />
								</span>
							</div>
							<p className="mt-3 text-xs leading-5 text-[#9ca3af]">{metric.help}</p>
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
		return valueLabel(value);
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
			).map((key) => ({ key, label: key }));

		if (visibleRows.length < 1) {
			return (
				<div className="rounded-md border border-[#2d2d36] bg-[#111116] p-8 text-center text-sm text-[#9ca3af]">
					{detailLoading
						? uiText(uiLanguage, "Loading...", "جاري التحميل...")
						: uiText(uiLanguage, "No records in this period.", "لا توجد حركات في هذه الفترة.")}
				</div>
			);
		}

		return (
			<div className="overflow-x-auto rounded-md border border-[#2d2d36]">
				<table className="min-w-full border-collapse text-sm">
					<thead>
						<tr className="border-b border-[#2d2d36] bg-[#18181f] text-[#c7c7d1]">
							{resolvedColumns.map((column) => (
								<th key={column.key} className="whitespace-nowrap px-3 py-3 text-start font-medium">
									{column.label}
								</th>
							))}
						</tr>
					</thead>
					<tbody>
						{visibleRows.map((row, index) => (
							<tr key={index} className="border-b border-[#24242d] text-[#e5e7eb] hover:bg-[#18181f]">
								{resolvedColumns.map((column) => (
									<td key={column.key} className="max-w-[340px] whitespace-nowrap px-3 py-3">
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

	const renderGenericReport = () => {
		if (detailLoading) {
			return (
				<div className="rounded-md border border-[#2d2d36] bg-[#111116] p-8 text-center text-sm text-[#9ca3af]">
					{uiText(uiLanguage, "Loading report...", "جاري تحميل التقرير...")}
				</div>
			);
		}
		if (detailError) {
			return (
				<div className="rounded-md border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-100">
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
			return renderRowsTable(operationalRows, selectedReport.columns);
		}
		if (selectedReport.key === "repair-jobs-financial") {
			const rows = Array.isArray(detailPayload.rows)
				? (detailPayload.rows as Array<Record<string, unknown>>)
				: [];
			return (
				<div className="space-y-4">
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
							<div key={item.key} className="rounded-md border border-[#2d2d36] bg-[#18181f] p-3">
								<p className="truncate text-xs text-[#9ca3af]">{item.key}</p>
								<p className="mt-2 truncate text-base font-semibold text-[#f1f1f3]">
									{isMoneyKey(item.key)
										? formatMoney(item.value)
										: isDateKey(item.key)
											? formatDate(item.value)
											: valueLabel(item.value)}
								</p>
							</div>
						))}
					</div>
				) : null}
				{tables.length > 0 ? (
					tables.map((table) => (
						<div key={table.key} className="space-y-2">
							<h3 className="text-sm font-semibold text-[#f1f1f3]">{table.key}</h3>
							{renderRowsTable(table.rows)}
						</div>
					))
				) : (
					<div className="rounded-md border border-[#2d2d36] bg-[#111116] p-8 text-center text-sm text-[#9ca3af]">
						{uiText(uiLanguage, "No records in this period.", "لا توجد حركات في هذه الفترة.")}
					</div>
				)}
			</div>
		);
	};

	return (
		<div className="space-y-5" dir={isRtl ? "rtl" : "ltr"}>
			<div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
				<div>
					<p className="text-sm text-[#9ca3af]">
						{uiText(uiLanguage, "Reports", "التقارير")}
					</p>
					<h1 className="text-2xl font-semibold text-[#f1f1f3]">
						{uiText(uiLanguage, "Clear Daily Follow-up", "متابعة يومية واضحة")}
					</h1>
					<p className="mt-1 max-w-3xl text-sm text-[#9ca3af]">
						{uiText(
							uiLanguage,
							"Revenue, profit, expenses, debts, cash movement and stock are separated so numbers do not get mixed.",
							"تم فصل الإيرادات والربح والمصروفات والديون وحركة الخزنة والمخزون حتى لا تختلط الأرقام.",
						)}
					</p>
				</div>
				<button
					type="button"
					onClick={() => {
						void loadOperationalReport();
						void loadDetailReport();
					}}
					className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-[#2d2d36] bg-[#18181f] px-4 text-sm text-[#f1f1f3] hover:bg-[#22222b]"
				>
					<RefreshCw size={16} className={isLoading || detailLoading ? "animate-spin" : ""} />
					{uiText(uiLanguage, "Refresh", "تحديث")}
				</button>
			</div>

			<div className="flex flex-col gap-3 rounded-md border border-[#2d2d36] bg-[#111116] p-3">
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
							className={`h-9 rounded-md px-3 text-sm ${
								preset === item.key
									? "bg-[#f1f1f3] text-[#111116]"
									: "bg-[#1b1b22] text-[#d1d5db] hover:bg-[#252530]"
							}`}
						>
							{item.label}
						</button>
					))}
				</div>
				<div className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
					<label className="text-sm text-[#c7c7d1]">
						<span className="mb-1 flex items-center gap-2">
							<CalendarDays size={15} />
							{uiText(uiLanguage, "From", "من تاريخ")}
						</span>
						<input
							type="date"
							value={range.from}
							onChange={(event) => {
								setPreset("custom");
								setRange((current) => ({ ...current, from: event.target.value }));
							}}
							className="h-10 w-full rounded-md border border-[#2d2d36] bg-[#18181f] px-3 text-[#f1f1f3]"
						/>
					</label>
					<label className="text-sm text-[#c7c7d1]">
						<span className="mb-1 flex items-center gap-2">
							<CalendarDays size={15} />
							{uiText(uiLanguage, "To", "إلى تاريخ")}
						</span>
						<input
							type="date"
							value={range.to}
							onChange={(event) => {
								setPreset("custom");
								setRange((current) => ({ ...current, to: event.target.value }));
							}}
							className="h-10 w-full rounded-md border border-[#2d2d36] bg-[#18181f] px-3 text-[#f1f1f3]"
						/>
					</label>
					<div className="flex items-end rounded-md bg-[#18181f] p-1">
						<button
							type="button"
							onClick={() => setViewMode("simple")}
							className={`h-9 rounded px-4 text-sm ${
								viewMode === "simple"
									? "bg-[#f1f1f3] text-[#111116]"
									: "text-[#d1d5db] hover:bg-[#252530]"
							}`}
						>
							{uiText(uiLanguage, "Simple summary", "ملخص مبسط")}
						</button>
						<button
							type="button"
							onClick={() => setViewMode("details")}
							className={`h-9 rounded px-4 text-sm ${
								viewMode === "details"
									? "bg-[#f1f1f3] text-[#111116]"
									: "text-[#d1d5db] hover:bg-[#252530]"
							}`}
						>
							{uiText(uiLanguage, "Full details", "تفاصيل كاملة")}
						</button>
					</div>
				</div>
			</div>

			{error ? (
				<div className="rounded-md border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-100">
					{error}
				</div>
			) : null}

			{viewMode === "simple" ? (
				<div className="space-y-6">
					{renderMetricSection(
						uiText(uiLanguage, "Period result", "نتيجة الفترة"),
						uiText(
							uiLanguage,
							"Actual sales and repair result for the selected period. Stock value is not included here.",
							"نتيجة المبيعات والصيانة الفعلية للفترة المحددة. قيمة المخزون لا تدخل هنا.",
						),
						periodMetrics,
					)}
					{renderMetricSection(
						uiText(uiLanguage, "Repair accounting", "محاسبة الصيانة"),
						uiText(
							uiLanguage,
							"Repair revenue is total repair invoices. Repair profit is after deducting the cost of parts used.",
							"إيرادات الصيانة هي إجمالي فواتير الصيانة، أما ربح الصيانة فهو بعد خصم تكلفة قطع الغيار المستخدمة.",
						),
						repairMetrics,
					)}
					{renderMetricSection(
						uiText(uiLanguage, "Cash and debts", "الكاش والمديونيات"),
						uiText(
							uiLanguage,
							"Cash is actual money movement. Receivables and supplier debts are separate balances.",
							"الكاش هو حركة النقد الفعلية. مديونيات العملاء وديون الموردين أرصدة منفصلة.",
						),
						cashDebtMetrics,
					)}
					{renderMetricSection(
						uiText(uiLanguage, "Inventory balance", "ملخص المخزون"),
						uiText(
							uiLanguage,
							"Inventory numbers are separate from actual period profit.",
							"أرقام المخزون منفصلة عن الربح الفعلي للفترة.",
						),
						inventoryMetrics,
					)}
					<div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-4 text-sm leading-6 text-amber-50">
						{uiText(
							uiLanguage,
							"Expected stock numbers are not actual profits. They estimate the value of current goods if sold.",
							"أرقام المخزون المتوقعة ليست أرباحًا فعلية، لكنها تقدير لقيمة البضاعة الموجودة إذا تم بيعها.",
						)}
					</div>
					<div className="grid gap-4 lg:grid-cols-3">
						<div className="rounded-md border border-[#2d2d36] bg-[#111116] p-4">
							<h2 className="text-base font-semibold text-[#f1f1f3]">
								{uiText(uiLanguage, "Revenue formula", "معادلة صافي الإيرادات")}
							</h2>
							<p className="mt-3 text-sm text-[#d1d5db]">
								{uiText(uiLanguage, "Net revenue = sales - discounts - returns", "صافي الإيرادات = المبيعات - الخصومات - المرتجعات")}
							</p>
						</div>
						<div className="rounded-md border border-[#2d2d36] bg-[#111116] p-4">
							<h2 className="text-base font-semibold text-[#f1f1f3]">
								{uiText(uiLanguage, "Gross profit formula", "معادلة مجمل الربح")}
							</h2>
							<p className="mt-3 text-sm text-[#d1d5db]">
								{uiText(uiLanguage, "Gross profit = net revenue - cost of goods sold", "مجمل الربح = صافي الإيرادات - تكلفة البضاعة المباعة")}
							</p>
						</div>
						<div className="rounded-md border border-[#2d2d36] bg-[#111116] p-4">
							<h2 className="text-base font-semibold text-[#f1f1f3]">
								{uiText(uiLanguage, "Final profit formula", "معادلة صافي الربح")}
							</h2>
							<p className="mt-3 text-sm text-[#d1d5db]">
								{uiText(uiLanguage, "Net profit = gross profit - expenses", "صافي الربح = مجمل الربح - المصروفات")}
							</p>
						</div>
					</div>
				</div>
			) : (
				<div className="space-y-4">
					<div className="rounded-md border border-[#2d2d36] bg-[#111116] p-3">
						<p className="mb-2 text-sm text-[#9ca3af]">
							{uiText(uiLanguage, "Choose report group", "اختر مجموعة التقرير")}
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
									className={`rounded-md border p-3 text-start ${
										detailGroup === group.key
											? "border-[#f1f1f3] bg-[#f1f1f3] text-[#111116]"
											: "border-[#2d2d36] bg-[#18181f] text-[#f1f1f3] hover:bg-[#22222b]"
									}`}
								>
									<p className="font-semibold">{group.label}</p>
									<p className={`mt-1 text-xs ${detailGroup === group.key ? "text-[#3f3f46]" : "text-[#9ca3af]"}`}>
										{group.description}
									</p>
								</button>
							))}
						</div>
					</div>

					<div className="rounded-md border border-[#2d2d36] bg-[#111116] p-3">
						<p className="mb-2 text-sm text-[#9ca3af]">
							{uiText(uiLanguage, "Reports in this group", "تقارير هذه المجموعة")}
						</p>
						<div className="flex flex-wrap gap-2">
							{activeGroup.reports.map((item) => (
								<button
									key={item.key}
									type="button"
									onClick={() => setSelectedReportKey(item.key)}
									className={`h-9 rounded-md px-3 text-sm ${
										selectedReport.key === item.key
											? "bg-[#f1f1f3] text-[#111116]"
											: "bg-[#1b1b22] text-[#d1d5db] hover:bg-[#252530]"
									}`}
								>
									{item.label}
								</button>
							))}
						</div>
					</div>

					<div className="rounded-md border border-[#2d2d36] bg-[#111116] p-4">
						<div className="mb-4 flex items-start gap-3">
							<span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-sky-500/15 text-sky-300">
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
								<h2 className="text-lg font-semibold text-[#f1f1f3]">
									{selectedReport.label}
								</h2>
								<p className="mt-1 text-sm leading-6 text-[#9ca3af]">
									{selectedReport.description}
								</p>
							</div>
						</div>
						{selectedReport.key === "cash-flow" || selectedReport.key === "cashMovements" ? (
							<div className="mb-4 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-50">
								{uiText(
									uiLanguage,
									"Cash flow shows actual cash movement. It is not the same as revenue or profit.",
									"التدفق النقدي يعرض حركة النقد الفعلية، وليس نفس الإيراد أو الربح.",
								)}
							</div>
						) : null}
						{selectedReport.key === "repair-jobs-financial" ? (
							<div className="mb-4 rounded-md border border-sky-500/30 bg-sky-500/10 p-3 text-sm text-sky-50">
								{uiText(
									uiLanguage,
									"Repair revenue is invoice total. Repair profit is invoice total minus the inventory cost of parts used. Later debt collection changes cash, not revenue.",
									"إيراد الصيانة هو إجمالي الفاتورة. ربح الصيانة هو إجمالي الفاتورة ناقص تكلفة قطع الغيار من المخزون. تحصيل الدين لاحقًا يغير الكاش وليس الإيراد.",
								)}
							</div>
						) : null}
						{renderGenericReport()}
					</div>
				</div>
			)}

			{isLoading ? (
				<div className="fixed bottom-4 end-4 rounded-md border border-[#2d2d36] bg-[#18181f] px-4 py-2 text-sm text-[#f1f1f3] shadow-lg">
					{uiText(uiLanguage, "Refreshing report...", "جاري تحديث التقرير...")}
				</div>
			) : null}
		</div>
	);
}

export default memo(ReportsPage);
