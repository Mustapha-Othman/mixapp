import {
	Activity,
	AlertTriangle,
	CircleDollarSign,
	ClipboardList,
	TrendingUp,
	Wrench,
} from "lucide-react";
import { memo, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
	Bar,
	BarChart,
	CartesianGrid,
	Line,
	LineChart,
	ResponsiveContainer,
	Tooltip,
	XAxis,
	YAxis,
} from "recharts";
import { useShallow } from "zustand/react/shallow";
import type { AppConfig } from "../../types/database";
import { useLang } from "../hooks/useLang";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useInventoryStore } from "../stores/inventoryStore";
import { useOperationsStore } from "../stores/operationsStore";
import { useUiStore } from "../stores/uiStore";

type BusinessStatusLevel = "critical" | "warning" | "healthy";

function DashboardPage() {
	const { t, uiLanguage } = useLang();
	const navigate = useNavigate();
	const { dashboard, lowStockItems } = useOperationsStore(
		useShallow((state) => ({
			dashboard: state.dashboard,
			lowStockItems: state.lowStockItems,
		})),
	);
	const { setPage, setInventoryWorkspaceTab } = useUiStore(
		useShallow((state) => ({
			setPage: state.setPage,
			setInventoryWorkspaceTab: state.setInventoryWorkspaceTab,
		})),
	);
	const setInventoryQuery = useInventoryStore(
		(state) => state.setInventoryQuery,
	);

	const { money, safeDateLabel, api } = useAppActionsStore(
		useShallow((state) => ({
			money: state.actions.money,
			safeDateLabel: state.actions.safeDateLabel,
			api: state.actions.api,
		})),
	);
	const localText = (en: string, ar: string) => (uiLanguage === "ar" ? ar : en);
	const [appConfig, setAppConfig] = useState<AppConfig | null>(null);

	useEffect(() => {
		let active = true;
		void api.appConfig
			.get()
			.then((payload: AppConfig) => {
				if (!active) {
					return;
				}
				setAppConfig(payload);
			})
			.catch(() => {
				if (!active) {
					return;
				}
				setAppConfig(null);
			});
		return () => {
			active = false;
		};
	}, [api]);

	if (!dashboard) {
		return null;
	}

	const topRow = (dashboard as any).topRow;
	const middleRow = (dashboard as any).middleRow;
	const bottomRow = (dashboard as any).bottomRow;
	if (!topRow || !middleRow || !bottomRow) {
		return null;
	}
	const cashPositionNow = Number(bottomRow.cashPositionNow || 0);
	const outstandingRepairValue = Number(bottomRow.outstandingRepairValue || 0);
	const lowStockCount = Number(bottomRow.lowStockAlerts?.count || 0);
	const lowStockRiskValue = Number(bottomRow.lowStockAlerts?.valueAtRisk || 0);
	const cashCriticalThreshold = Number(
		appConfig?.dashboardCashCriticalAmount ?? 0,
	);
	const cashWarningThreshold = Math.max(
		cashCriticalThreshold,
		Number(appConfig?.dashboardCashWarningAmount ?? 1000),
	);
	const outstandingCriticalThreshold = Math.max(
		0,
		Number(appConfig?.dashboardOutstandingRepairCriticalAmount ?? 25000),
	);
	const outstandingWarningThreshold = Math.min(
		outstandingCriticalThreshold,
		Math.max(
			0,
			Number(appConfig?.dashboardOutstandingRepairWarningAmount ?? 10000),
		),
	);
	const lowStockCountCriticalThreshold = Math.max(
		0,
		Math.round(Number(appConfig?.dashboardLowStockCountCritical ?? 10)),
	);
	const lowStockCountWarningThreshold = Math.min(
		lowStockCountCriticalThreshold,
		Math.max(
			0,
			Math.round(Number(appConfig?.dashboardLowStockCountWarning ?? 5)),
		),
	);
	const lowStockValueCriticalThreshold = Math.max(
		0,
		Number(appConfig?.dashboardLowStockValueCriticalAmount ?? 20000),
	);
	const lowStockValueWarningThreshold = Math.min(
		lowStockValueCriticalThreshold,
		Math.max(
			0,
			Number(appConfig?.dashboardLowStockValueWarningAmount ?? 10000),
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
			lowStockCount >= lowStockCountCriticalThreshold) ||
		(lowStockValueCriticalThreshold > 0 &&
			lowStockRiskValue >= lowStockValueCriticalThreshold)
			? "critical"
			: (lowStockCountWarningThreshold > 0 &&
						lowStockCount >= lowStockCountWarningThreshold) ||
					(lowStockValueWarningThreshold > 0 &&
						lowStockRiskValue >= lowStockValueWarningThreshold)
				? "warning"
				: "healthy";

	const businessStatusRows = [
		{
			key: "cash",
			level: cashLevel,
			title: t("dashboard.cashPositionNow"),
			value: money(cashPositionNow),
			helper:
				cashLevel === "critical"
					? t("dashboard.cashNegativeHint")
					: cashLevel === "warning"
						? t("dashboard.cashLowBufferHint")
						: t("dashboard.cashHealthyHint"),
		},
		{
			key: "repairs",
			level: outstandingLevel,
			title: t("dashboard.outstandingRepairValue"),
			value: money(outstandingRepairValue),
			helper:
				outstandingLevel === "critical"
					? t("dashboard.outstandingHighHint")
					: outstandingLevel === "warning"
						? t("dashboard.outstandingMonitorHint")
						: t("dashboard.outstandingHealthyHint"),
		},
		{
			key: "stock",
			level: stockLevel,
			title: t("dashboard.lowStockAlerts"),
			value: `${lowStockCount}`,
			helper:
				stockLevel === "critical"
					? t("dashboard.stockCriticalHint")
					: stockLevel === "warning"
						? t("dashboard.stockMonitorHint")
						: t("dashboard.stockHealthyHint"),
			subValue: `${t("dashboard.valueAtRisk")} ${money(lowStockRiskValue)}`,
		},
	].sort((left, right) => {
		const rank: Record<BusinessStatusLevel, number> = {
			critical: 0,
			warning: 1,
			healthy: 2,
		};
		return rank[left.level] - rank[right.level];
	});
	const businessStatusCounts = businessStatusRows.reduce(
		(accumulator, row) => ({
			...accumulator,
			[row.level]: accumulator[row.level] + 1,
		}),
		{ critical: 0, warning: 0, healthy: 0 },
	);
	const statusLabel = (level: BusinessStatusLevel) =>
		level === "critical"
			? t("dashboard.critical")
			: level === "warning"
				? t("dashboard.watch")
				: t("dashboard.healthy");
	const statusTone: Record<
		BusinessStatusLevel,
		{ card: string; badge: string }
	> = {
		critical: {
			card: "border-[#ef4444]/50 bg-[#ef4444]/5",
			badge: "border-[#ef4444]/50 bg-[#ef4444]/15 text-[#fca5a5]",
		},
		warning: {
			card: "border-[#f59e0b]/50 bg-[#f59e0b]/5",
			badge: "border-[#f59e0b]/50 bg-[#f59e0b]/15 text-[#fcd34d]",
		},
		healthy: {
			card: "border-[#22c55e]/40 bg-[#22c55e]/5",
			badge: "border-[#22c55e]/40 bg-[#22c55e]/15 text-[#86efac]",
		},
	};
	const priorityActions = businessStatusRows
		.filter((row) => row.level !== "healthy")
		.map((row) => {
			if (row.key === "cash") {
				return t("dashboard.actionReviewCashFlow");
			}
			if (row.key === "repairs") {
				return t("dashboard.actionFollowUpRepairs");
			}
			return t("dashboard.actionReorderStock");
		});
	const revenueLineRows = Array.isArray(middleRow.revenueThisMonthVsLastMonth)
		? middleRow.revenueThisMonthVsLastMonth.map((row: any) => {
				const thisMonthRaw =
					typeof row?.thisMonth === "number"
						? row.thisMonth
						: row?.thisMonth?.revenue;
				const lastMonthRaw =
					typeof row?.lastMonth === "number"
						? row.lastMonth
						: row?.lastMonth?.revenue ?? row?.prevMonth?.revenue;
				return {
					day: Number(row?.day || 0),
					thisMonth: Number(thisMonthRaw || 0),
					lastMonth: Number(lastMonthRaw || 0),
				};
			})
		: [];
	const outOfStockActionItems = [...(lowStockItems || [])]
		.filter((item: any) => Number(item.quantity) <= 0)
		.sort(
			(left: any, right: any) =>
				Math.max(
					0,
					Number(right.minQuantity || 0) - Number(right.quantity || 0),
				) -
				Math.max(0, Number(left.minQuantity || 0) - Number(left.quantity || 0)),
		)
		.slice(0, 5);
	const openRefillQueue = () => {
		setInventoryWorkspaceTab("stock");
		setInventoryQuery((prev: any) => ({
			...prev,
			page: 1,
			stockState: "REFILL",
			sortBy: "quantity",
			sortOrder: "asc",
		}));
		setPage("inventory");
		navigate("/inventory?view=refill-queue");
	};
	const resolveTrendCounts = (
		trendCashPosition: number,
		trendOutstandingRepairValue: number,
		trendLowStockCount: number,
		trendLowStockValueAtRisk: number,
	) => {
		const trendCashLevel: BusinessStatusLevel =
			trendCashPosition < cashCriticalThreshold
				? "critical"
				: trendCashPosition < cashWarningThreshold
					? "warning"
					: "healthy";
		const trendOutstandingLevel: BusinessStatusLevel =
			outstandingCriticalThreshold > 0 &&
			trendOutstandingRepairValue >= outstandingCriticalThreshold
				? "critical"
				: outstandingWarningThreshold > 0 &&
						trendOutstandingRepairValue >= outstandingWarningThreshold
					? "warning"
					: "healthy";
		const trendStockLevel: BusinessStatusLevel =
			(lowStockCountCriticalThreshold > 0 &&
				trendLowStockCount >= lowStockCountCriticalThreshold) ||
			(lowStockValueCriticalThreshold > 0 &&
				trendLowStockValueAtRisk >= lowStockValueCriticalThreshold)
				? "critical"
				: (lowStockCountWarningThreshold > 0 &&
							trendLowStockCount >= lowStockCountWarningThreshold) ||
						(lowStockValueWarningThreshold > 0 &&
							trendLowStockValueAtRisk >= lowStockValueWarningThreshold)
					? "warning"
					: "healthy";
		const critical =
			(trendCashLevel === "critical" ? 1 : 0) +
			(trendOutstandingLevel === "critical" ? 1 : 0) +
			(trendStockLevel === "critical" ? 1 : 0);
		const warning =
			(trendCashLevel === "warning" ? 1 : 0) +
			(trendOutstandingLevel === "warning" ? 1 : 0) +
			(trendStockLevel === "warning" ? 1 : 0);
		const healthy = Math.max(0, 3 - critical - warning);
		return {
			critical,
			warning,
			healthy,
		};
	};
	const serverStatusTrendRows = Array.isArray(
		(dashboard as any).statusTrend7Days,
	)
		? (dashboard as any).statusTrend7Days
		: [];
	const statusTrendRows =
		serverStatusTrendRows.length > 0
			? serverStatusTrendRows.map((row: any) => {
					const dayValue = `${row?.day ?? ""}`.trim();
					const dayLabel =
						dayValue.length >= 10 ? dayValue.slice(8, 10) : dayValue || "-";
					return {
						day: dayLabel,
						...resolveTrendCounts(
							Number(row?.cashPosition || 0),
							Number(row?.outstandingRepairValue || 0),
							Number(row?.lowStockCount || 0),
							Number(row?.lowStockValueAtRisk || 0),
						),
					};
				})
			: (() => {
					const revenueRows = Array.isArray(
						middleRow.revenueThisMonthVsLastMonth,
					)
						? middleRow.revenueThisMonthVsLastMonth
						: [];
					const expenseRows = Array.isArray(
						middleRow.expensesThisMonthVsLastMonth,
					)
						? middleRow.expensesThisMonthVsLastMonth
						: [];
					const revenueByDay = new Map<number, number>();
					const expenseByDay = new Map<number, number>();
					revenueRows.forEach((row: any) => {
						const day = Number(row?.day || 0);
						const thisMonthValue =
							typeof row?.thisMonth === "number"
								? row.thisMonth
								: Number(row?.thisMonth?.revenue ?? 0);
						if (day > 0) {
							revenueByDay.set(day, Number(thisMonthValue || 0));
						}
					});
					expenseRows.forEach((row: any) => {
						const day = Number(row?.day || 0);
						if (day > 0) {
							expenseByDay.set(day, Number(row?.thisMonth || 0));
						}
					});
					const todayDate = new Date();
					const todayDay = todayDate.getDate();
					let runningFutureNet = 0;
					const estimatedRows = [];
					for (let day = todayDay; day >= 1; day -= 1) {
						const dayRevenue = revenueByDay.get(day) ?? 0;
						const dayExpense = expenseByDay.get(day) ?? 0;
						const dayNet = dayRevenue - dayExpense;
						const estimatedCash = cashPositionNow - runningFutureNet;
						estimatedRows.unshift({
							day: `${day}`.padStart(2, "0"),
							...resolveTrendCounts(
								estimatedCash,
								outstandingRepairValue,
								lowStockCount,
								lowStockRiskValue,
							),
						});
						runningFutureNet += dayNet;
					}
					return estimatedRows.slice(-7);
				})();

	return (
		<div className="space-y-5 animate-page">
			<div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<div className="flex items-center justify-between text-[#6b7280]">
						<span className="text-xl">{t("dashboard.todayRevenue")}</span>
						<CircleDollarSign className="h-10 w-10 text-[#22c55e]" />
					</div>
					<div className="mt-2 text-3xl font-semibold text-[#f1f1f3]">
						<b className="dark:text-yellow-400 text-indigo-700">
							{money(topRow.todayRevenue)}
						</b>
					</div>
					<p className="text-sm text-[#9ca3af]">
						{t("dashboard.vsYesterday")}{" "}
						<b
							className={`${
								topRow.todayRevenueVsYesterday?.amount >= 0
									? "text-green-400"
									: "text-red-400"
							}`}
						>
							{topRow.todayRevenueVsYesterday?.amount >= 0 ? "↑" : "↓"}
							{topRow.todayRevenueVsYesterday?.percent?.toFixed?.(2) || "0.00"}%
						</b>
					</p>
				</div>
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<div className="flex items-center justify-between text-[#6b7280]">
						<span className="text-xl">{t("dashboard.todayProfit")}</span>
						<TrendingUp className="h-10 w-10 text-[#6366f1]" />
					</div>
					<div className="mt-2 text-3xl font-semibold text-[#f1f1f3]">
						<b className="dark:text-yellow-400 text-indigo-700">
							{money(topRow.todayProfit)}
						</b>
					</div>
					<p className="text-sm text-[#9ca3af]">
						{t("dashboard.margin")}{" "}
						<b className="dark:text-yellow-400 text-indigo-700">
							{(topRow.todayProfitMarginPercent || 0).toFixed(2)}%
						</b>
					</p>
				</div>
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<div className="flex items-center justify-between text-[#6b7280]">
						<span className="text-xl">{t("dashboard.transactions")}</span>
						<Activity className="h-10 w-10 text-[#f59e0b]" />
					</div>
					<div className="mt-2 text-3xl font-semibold text-[#f1f1f3]">
						{topRow.todayTransactions}
					</div>
					<p className="text-sm text-[#9ca3af]">
						{t("dashboard.avg")} {money(topRow.averageTransactionValue)}{" "}
						{t("dashboard.each")}
					</p>
				</div>
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<div className="flex items-center justify-between text-[#6b7280]">
						<span className="text-xl">{t("dashboard.activeRepairs")}</span>
						<Wrench className="h-10 w-10 text-[#ef4444]" />
					</div>
					<div className="mt-2 text-3xl font-semibold text-[#f1f1f3]">
						{topRow.activeRepairs}
					</div>
					<p className="text-sm text-[#9ca3af]">
						{topRow.readyRepairsToday} {t("dashboard.readyToday")}
					</p>
				</div>
			</div>

			<div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4 xl:col-span-2 order-1">
					<h3 className="mb-2 text-2xl font-semibold text-[#f1f1f3]">
						{t("dashboard.revenueThisMonthVsLastMonth")}
					</h3>
					<div className="h-72">
						<ResponsiveContainer width="100%" height="100%">
							<LineChart data={revenueLineRows}>
								<CartesianGrid strokeDasharray="3 3" stroke="#2a2a35" />
								<XAxis dataKey="day" tick={{ fill: "#9ca3af", fontSize: 16 }} />
								<YAxis tick={{ fill: "#9ca3af", fontSize: 16 }} />
								<Tooltip />
								<Line
									type="monotone"
									dataKey="thisMonth"
									name={t("dashboard.thisMonth")}
									stroke="#6366f1"
									strokeWidth={5}
								/>
								<Line
									type="monotone"
									dataKey="lastMonth"
									name={t("dashboard.lastMonth")}
									stroke="#22c55e"
									strokeWidth={1}
								/>
							</LineChart>
						</ResponsiveContainer>
					</div>
				</div>
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4 order-2">
					<h3 className="mb-2 text-2xl font-semibold text-[#f1f1f3]">
						{t("dashboard.recentTransactions")}
					</h3>
					<div className="space-y-2">
						{(bottomRow.recentTransactions || []).map((row: any) => (
							<div
								key={row.saleId}
								className="rounded-lg border border-[#2a2a35] bg-[#0f0f10] px-3 py-2"
							>
								<p className="text-lg font-medium text-[#f1f1f3]">
									{row.saleNumber} - {row.customerName}
								</p>
								<p className="text-sm text-[#9ca3af]">
									{row.cashierName} •{" "}
									<b className="dark:text-yellow-400 text-indigo-700">
										{money(row.amount)}
									</b>{" "}
									• {safeDateLabel(row.paidAt)}
								</p>
							</div>
						))}
						{(bottomRow.recentTransactions || []).length < 1 ? (
							<p className="text-[11px] text-[#9ca3af]">
								{t("dashboard.noTransactionsYet")}
							</p>
						) : null}
					</div>
				</div>
			</div>

			<div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
				<div className="space-y-5">
					<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4 min-h-full">
						<h3 className="mb-2 text-2xl font-semibold text-[#f1f1f3]">
							{t("dashboard.top5SellingProductsWeek")}
						</h3>
						<div className="space-y-2">
							{(middleRow.topSellingProductsThisWeek || []).map((row: any) => (
								<div
									key={`${row.sku}-${row.productName}`}
									className="rounded-lg border border-[#2a2a35] bg-[#0f0f10] px-3 py-2"
								>
									<p className="text-sm font-medium text-[#f1f1f3]">
										{row.productName}
									</p>
									<p className="text-sm text-[#9ca3af]">
										{row.sku} • {row.unitsSold} {t("dashboard.units")} •{" "}
										<b className="dark:text-yellow-400 text-indigo-700">
											{money(row.revenue)}
										</b>
									</p>
								</div>
							))}
							{(middleRow.topSellingProductsThisWeek || []).length < 1 ? (
								<p className="text-lg text-[#9ca3af] mt-4">
									{t("dashboard.noSalesWeek")}
								</p>
							) : null}
						</div>
					</div>
				</div>
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4 xl:col-span-2">
					<h3 className="mb-2 text-2xl font-semibold text-[#f1f1f3]">
						{t("dashboard.expensesThisMonthVsLastMonth")}
					</h3>
					<div className="h-72">
						<ResponsiveContainer width="100%" height="100%">
							<BarChart data={middleRow.expensesThisMonthVsLastMonth || []}>
								<CartesianGrid strokeDasharray="3 3" stroke="#2a2a35" />
								<XAxis dataKey="day" tick={{ fill: "#9ca3af", fontSize: 11 }} />
								<YAxis tick={{ fill: "#9ca3af", fontSize: 11 }} />
								<Tooltip />
								<Bar
									dataKey="thisMonth"
									name={t("dashboard.thisMonth")}
									fill="#f59e0b"
								/>
								<Bar
									dataKey="lastMonth"
									name={t("dashboard.lastMonth")}
									fill="#22c55e"
								/>
							</BarChart>
						</ResponsiveContainer>
					</div>
				</div>
			</div>

			<div className="grid grid-cols-3 gap-5">
				<div className="rounded-xl border border-[#ef4444]/40 bg-red-400/20 p-4">
					<p className="text-lg font-semibold text-[#f1f1f3]">
						<AlertTriangle className="mr-2 inline-block h-5 w-5 text-[#f87171]" />
						{localText("Action Needed: Refill", "إجراء مطلوب: إعادة تعبئة")}
					</p>
					<p className="mt-1 text-base text-[#9ca3af]">
						{localText(
							"Top out-of-stock items that need immediate restock.",
							"أهم العناصر النافدة من المخزون التي تحتاج إعادة تعبئة فورية.",
						)}
					</p>
					{outOfStockActionItems.length > 0 ? (
						<div className="mt-3 space-y-2">
							{outOfStockActionItems.map((item: any) => (
								<div
									key={item.id}
									className="rounded border border-gray-300 dark:border-gray-800 bg-[#0f0f10] px-3 py-2"
								>
									<p className="text-sm font-medium text-[#f1f1f3]">
										{item.name}
									</p>
									<p className="text-sm text-[#9ca3af]">
										{item.sku} • {localText("Stock", "المخزون")}:{" "}
										{item.quantity}
										{" • "}
										{localText("Min", "الحد الأدنى")}: {item.minQuantity}
									</p>
								</div>
							))}
						</div>
					) : (
						<p className="mt-3 text-base text-[#9ca3af]">
							{localText(
								"No out-of-stock items right now.",
								"لا توجد عناصر نافدة المخزون حاليًا.",
							)}
						</p>
					)}
					<div className="mt-3">
						<button
							type="button"
							onClick={openRefillQueue}
							className="rounded-md bg-[#f59e0b] px-3 py-2 text-sm! font-semibold text-black"
						>
							{localText("Open Refill Queue", "افتح قائمة إعادة التعبئة")}
						</button>
					</div>
				</div>
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<h3 className="mb-2 text-2xl font-semibold text-[#f1f1f3]">
						{t("dashboard.businessStatus")}
					</h3>
					<p className="mb-3 text-base text-[#9ca3af]">
						{businessStatusCounts.critical} {t("dashboard.critical")} •{" "}
						{businessStatusCounts.warning} {t("dashboard.watch")} •{" "}
						{businessStatusCounts.healthy} {t("dashboard.healthy")} •{" "}
						{t("dashboard.prioritySortedCriticalFirst")}
					</p>
					<div className="space-y-3 text-lg">
						{businessStatusRows.map((row) => (
							<div
								key={row.key}
								className={`rounded border p-3 ${statusTone[row.level].card}`}
							>
								<div className="flex items-start justify-between gap-2">
									<p className="text-base text-[#9ca3af]">{row.title}</p>
									<span
										className={`rounded border px-2 py-0.5 text-sm font-semibold ${statusTone[row.level].badge}`}
									>
										{statusLabel(row.level)}
									</span>
								</div>
								<p className="text-xl font-semibold text-[#f1f1f3]">
									<b className="dark:text-yellow-400 text-indigo-700">
										{row.value}
									</b>
								</p>
								{row.subValue ? (
									<p className="text-base text-[#9ca3af]">{row.subValue}</p>
								) : null}
								<p className="text-base text-[#9ca3af]">{row.helper}</p>
							</div>
						))}
					</div>
				</div>

				<div className="flex flex-col gap-5">
					<div className="rounded-xl border border-dashed border-[#2a2a35] bg-[#1a1a1f] p-4">
						<p className="text-lg font-semibold text-[#f1f1f3]">
							<ClipboardList className="mr-2 inline-block h-5 w-5 text-[#f59e0b]" />
							{t("dashboard.recommendedActions")}
						</p>
						{priorityActions.length > 0 ? (
							<div className="mt-2 space-y-2">
								{priorityActions.map((action, index) => (
									<p
										key={`${action}-${
											// biome-ignore lint/suspicious/noArrayIndexKey: index key
											index
										}`}
										className="text-base text-[#9ca3af]"
									>
										{index + 1}. {action}
									</p>
								))}
							</div>
						) : (
							<p className="mt-2 text-base text-[#9ca3af]">
								{t("dashboard.noPriorityActions")}
							</p>
						)}
					</div>

					<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
						<p className="text-lg font-semibold text-[#f1f1f3]">
							{t("dashboard.statusTrend7Days")}
						</p>
						<p className="mt-1 text-base text-[#9ca3af]">
							{t("dashboard.statusTrendHint")}
						</p>
						{statusTrendRows.length > 0 ? (
							<div className="mt-3 h-44">
								<ResponsiveContainer width="100%" height="100%">
									<BarChart data={statusTrendRows}>
										<CartesianGrid strokeDasharray="3 3" stroke="#2a2a35" />
										<XAxis
											dataKey="day"
											tick={{ fill: "#9ca3af", fontSize: 12 }}
										/>
										<YAxis
											allowDecimals={false}
											domain={[0, 3]}
											tick={{ fill: "#9ca3af", fontSize: 12 }}
										/>
										<Tooltip />
										<Bar
											dataKey="critical"
											stackId="status"
											name={t("dashboard.critical")}
											fill="#ef4444"
										/>
										<Bar
											dataKey="warning"
											stackId="status"
											name={t("dashboard.watch")}
											fill="#f59e0b"
										/>
										<Bar
											dataKey="healthy"
											stackId="status"
											name={t("dashboard.healthy")}
											fill="#22c55e"
										/>
									</BarChart>
								</ResponsiveContainer>
							</div>
						) : (
							<p className="mt-3 text-base text-[#9ca3af]">
								{t("dashboard.noStatusTrendData")}
							</p>
						)}
					</div>
				</div>
			</div>
		</div>
	);
}

export default memo(DashboardPage);
