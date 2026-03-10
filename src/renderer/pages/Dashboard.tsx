import { memo } from "react";
import {
	Activity,
	CircleDollarSign,
	ClipboardList,
	TrendingUp,
	Wrench,
} from "lucide-react";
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
import { useAppActionsStore } from "../stores/appActionsStore";
import { useOperationsStore } from "../stores/operationsStore";

function DashboardPage() {
	const { dashboard } = useOperationsStore(
		useShallow((state) => ({
			dashboard: state.dashboard,
		})),
	);

	const { money, safeDateLabel } = useAppActionsStore(
		useShallow((state) => ({
			money: state.actions.money,
			safeDateLabel: state.actions.safeDateLabel,
		})),
	);

	if (!dashboard) {
		return null;
	}

	const topRow = (dashboard as any).topRow;
	const middleRow = (dashboard as any).middleRow;
	const bottomRow = (dashboard as any).bottomRow;
	if (!topRow || !middleRow || !bottomRow) {
		return null;
	}

	return (
		<div className="space-y-5 animate-page">
			<div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<div className="flex items-center justify-between text-[#6b7280]">
						<span className="text-xs">Today Revenue</span>
						<CircleDollarSign className="h-4 w-4 text-[#22c55e]" />
					</div>
					<div className="mt-2 text-xl font-semibold text-[#f1f1f3]">
						{money(topRow.todayRevenue)}
					</div>
					<p className="text-[11px] text-[#9ca3af]">
						vs yesterday {topRow.todayRevenueVsYesterday?.amount >= 0 ? "↑" : "↓"}{" "}
						{topRow.todayRevenueVsYesterday?.percent?.toFixed?.(2) || "0.00"}%
					</p>
				</div>
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<div className="flex items-center justify-between text-[#6b7280]">
						<span className="text-xs">Today Profit</span>
						<TrendingUp className="h-4 w-4 text-[#6366f1]" />
					</div>
					<div className="mt-2 text-xl font-semibold text-[#f1f1f3]">
						{money(topRow.todayProfit)}
					</div>
					<p className="text-[11px] text-[#9ca3af]">
						margin {(topRow.todayProfitMarginPercent || 0).toFixed(2)}%
					</p>
				</div>
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<div className="flex items-center justify-between text-[#6b7280]">
						<span className="text-xs">Transactions</span>
						<Activity className="h-4 w-4 text-[#f59e0b]" />
					</div>
					<div className="mt-2 text-xl font-semibold text-[#f1f1f3]">
						{topRow.todayTransactions}
					</div>
					<p className="text-[11px] text-[#9ca3af]">
						avg {money(topRow.averageTransactionValue)} each
					</p>
				</div>
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<div className="flex items-center justify-between text-[#6b7280]">
						<span className="text-xs">Active Repairs</span>
						<Wrench className="h-4 w-4 text-[#ef4444]" />
					</div>
					<div className="mt-2 text-xl font-semibold text-[#f1f1f3]">
						{topRow.activeRepairs}
					</div>
					<p className="text-[11px] text-[#9ca3af]">
						{topRow.readyRepairsToday} ready today
					</p>
				</div>
			</div>

			<div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4 xl:col-span-2">
					<h3 className="mb-2 text-sm font-semibold text-[#f1f1f3]">
						Revenue This Month vs Last Month
					</h3>
					<div className="h-72">
						<ResponsiveContainer width="100%" height="100%">
							<LineChart data={middleRow.revenueThisMonthVsLastMonth || []}>
								<CartesianGrid strokeDasharray="3 3" stroke="#2a2a35" />
								<XAxis dataKey="day" tick={{ fill: "#9ca3af", fontSize: 11 }} />
								<YAxis tick={{ fill: "#9ca3af", fontSize: 11 }} />
								<Tooltip />
								<Line type="monotone" dataKey="thisMonth" stroke="#6366f1" strokeWidth={2} />
								<Line type="monotone" dataKey="lastMonth" stroke="#22c55e" strokeWidth={2} />
							</LineChart>
						</ResponsiveContainer>
					</div>
				</div>
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<h3 className="mb-2 text-sm font-semibold text-[#f1f1f3]">
						Top 5 Selling Products (Week)
					</h3>
					<div className="space-y-2">
						{(middleRow.topSellingProductsThisWeek || []).map((row: any) => (
							<div
								key={`${row.sku}-${row.productName}`}
								className="rounded-lg border border-[#2a2a35] bg-[#0f0f10] px-3 py-2"
							>
								<p className="text-xs font-medium text-[#f1f1f3]">{row.productName}</p>
								<p className="text-[11px] text-[#9ca3af]">
									{row.sku} • {row.unitsSold} units • {money(row.revenue)}
								</p>
							</div>
						))}
						{(middleRow.topSellingProductsThisWeek || []).length < 1 ? (
							<p className="text-[11px] text-[#9ca3af]">No sales yet this week.</p>
						) : null}
					</div>
				</div>
			</div>

			<div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<h3 className="mb-2 text-sm font-semibold text-[#f1f1f3]">
						Expenses This Month vs Last Month
					</h3>
					<div className="h-72">
						<ResponsiveContainer width="100%" height="100%">
							<BarChart data={middleRow.expensesThisMonthVsLastMonth || []}>
								<CartesianGrid strokeDasharray="3 3" stroke="#2a2a35" />
								<XAxis dataKey="day" tick={{ fill: "#9ca3af", fontSize: 11 }} />
								<YAxis tick={{ fill: "#9ca3af", fontSize: 11 }} />
								<Tooltip />
								<Bar dataKey="thisMonth" fill="#f59e0b" />
								<Bar dataKey="lastMonth" fill="#22c55e" />
							</BarChart>
						</ResponsiveContainer>
					</div>
				</div>
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<h3 className="mb-2 text-sm font-semibold text-[#f1f1f3]">
						Cash Position & Alerts
					</h3>
					<div className="space-y-2 text-xs">
						<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3">
							<p className="text-[#9ca3af]">Cash Position Now</p>
							<p className="text-lg font-semibold text-[#f1f1f3]">
								{money(bottomRow.cashPositionNow)}
							</p>
						</div>
						<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3">
							<p className="text-[#9ca3af]">Outstanding Repair Value</p>
							<p className="text-lg font-semibold text-[#f1f1f3]">
								{money(bottomRow.outstandingRepairValue)}
							</p>
						</div>
						<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3">
							<p className="text-[#9ca3af]">Low Stock Alerts</p>
							<p className="text-lg font-semibold text-[#f1f1f3]">
								{bottomRow.lowStockAlerts?.count || 0}
							</p>
							<p className="text-[11px] text-[#9ca3af]">
								Value at risk {money(bottomRow.lowStockAlerts?.valueAtRisk || 0)}
							</p>
						</div>
					</div>
				</div>
			</div>

			<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
				<h3 className="mb-2 text-sm font-semibold text-[#f1f1f3]">
					Recent Transactions
				</h3>
				<div className="space-y-2">
					{(bottomRow.recentTransactions || []).map((row: any) => (
						<div
							key={row.saleId}
							className="rounded-lg border border-[#2a2a35] bg-[#0f0f10] px-3 py-2"
						>
							<p className="text-xs font-medium text-[#f1f1f3]">
								{row.saleNumber} - {row.customerName}
							</p>
							<p className="text-[11px] text-[#9ca3af]">
								{row.cashierName} • {money(row.amount)} • {safeDateLabel(row.paidAt)}
							</p>
						</div>
					))}
					{(bottomRow.recentTransactions || []).length < 1 ? (
						<p className="text-[11px] text-[#9ca3af]">No transactions yet.</p>
					) : null}
				</div>
			</div>
		</div>
	);
}

export default memo(DashboardPage);
