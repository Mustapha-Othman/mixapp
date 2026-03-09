import { memo } from "react";
import { format } from "date-fns";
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
import { useAppActionsStore } from "../stores/appActionsStore";
import { useOperationsStore } from "../stores/operationsStore";

const cx = (...classes: Array<string | false | null | undefined>) =>
	classes.filter(Boolean).join(" ");

const CATEGORY_COLORS = [
	"#6366f1",
	"#22c55e",
	"#f59e0b",
	"#ef4444",
	"#06b6d4",
	"#8b5cf6",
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

	const { exportReport, money, toNumber } = useAppActionsStore(
		useShallow((state) => ({
			exportReport: state.actions.exportReport,
			money: state.actions.money,
			toNumber: state.actions.toNumber,
		})),
	);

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
							if (preset.key === "today") {
								setReportRange({
									from: format(now, "yyyy-MM-dd"),
									to: format(now, "yyyy-MM-dd"),
								});
							}
							if (preset.key === "week") {
								setReportRange({
									from: format(new Date(now.setDate(now.getDate() - 6)), "yyyy-MM-dd"),
									to: format(new Date(), "yyyy-MM-dd"),
								});
							}
							if (preset.key === "month") {
								setReportRange({
									from: format(new Date(new Date().setDate(1)), "yyyy-MM-dd"),
									to: format(new Date(), "yyyy-MM-dd"),
								});
							}
							if (preset.key === "year") {
								setReportRange({
									from: format(new Date(new Date().getFullYear(), 0, 1), "yyyy-MM-dd"),
									to: format(new Date(), "yyyy-MM-dd"),
								});
							}
						}}
						className="rounded-md border border-[#2a2a35] px-2 py-1 text-xs"
					>
						{preset.label}
					</button>
				))}
				<input
					type="date"
					value={reportRange.from}
					onChange={(event) => setReportRange((prev: any) => ({ ...prev, from: event.target.value }))}
					className="rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1 text-xs"
				/>
				<input
					type="date"
					value={reportRange.to}
					onChange={(event) => setReportRange((prev: any) => ({ ...prev, to: event.target.value }))}
					className="rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1 text-xs"
				/>
				<div className="ml-auto flex gap-2">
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
				</div>
			</div>
			<div className="flex flex-wrap gap-2">
				{[
					{ key: "income", label: "Income Report" },
					{ key: "expenses", label: "Expense Report" },
					{ key: "profit-loss", label: "Profit & Loss" },
					{ key: "inventory", label: "Inventory" },
					{ key: "repair-performance", label: "Repair Performance" },
				].map((tab) => (
					<button
						key={tab.key}
						type="button"
						onClick={() =>
							setReportTab(
								tab.key as
									| "income"
									| "expenses"
									| "profit-loss"
									| "inventory"
									| "repair-performance",
							)
						}
						className={cx(
							"rounded-md px-3 py-1 text-xs",
							reportTab === tab.key ? "bg-[#6366f1] text-white" : "border border-[#2a2a35]",
						)}
					>
						{tab.label}
					</button>
				))}
			</div>
			<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
				{reportTab === "income" ? (
					<div className="space-y-4 text-xs">
						<div className="grid grid-cols-1 gap-3 md:grid-cols-2">
							<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3">
								<p className="text-[#6b7280]">Repair Revenue</p>
								<p className="text-lg font-semibold text-[#f1f1f3]">
									{money(toNumber(reportData.totalRepairRevenue || 0))}
								</p>
							</div>
							<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3">
								<p className="text-[#6b7280]">Store Sales Revenue</p>
								<p className="text-lg font-semibold text-[#f1f1f3]">
									{money(toNumber(reportData.totalSaleRevenue || 0))}
								</p>
							</div>
						</div>
						<div className="h-72">
							<ResponsiveContainer width="100%" height="100%">
								<LineChart data={reportData.breakdown || []}>
									<CartesianGrid strokeDasharray="3 3" stroke="#2a2a35" />
									<XAxis dataKey="date" tick={{ fill: "#9ca3af", fontSize: 11 }} />
									<YAxis tick={{ fill: "#9ca3af", fontSize: 11 }} />
									<Tooltip />
									<Line
										type="monotone"
										dataKey="totalRevenue"
										stroke="#6366f1"
										strokeWidth={2}
									/>
								</LineChart>
							</ResponsiveContainer>
						</div>
					</div>
				) : null}

				{reportTab === "expenses" ? (
					<div className="space-y-4 text-xs">
						<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3">
							<p className="text-[#6b7280]">Total Expenses</p>
							<p className="text-lg font-semibold text-[#f1f1f3]">
								{money(toNumber(reportData.totalExpenses || 0))}
							</p>
						</div>
						<div className="h-72">
							<ResponsiveContainer width="100%" height="100%">
								<PieChart>
									<Pie
										data={reportData.byCategory || []}
										dataKey="amount"
										nameKey="category"
										cx="50%"
										cy="50%"
										outerRadius={120}
										label
									>
										{(reportData.byCategory || []).map((_: any, index: number) => (
											<Cell
												key={`cell-${index}`}
												fill={CATEGORY_COLORS[index % CATEGORY_COLORS.length]}
											/>
										))}
									</Pie>
									<Tooltip />
								</PieChart>
							</ResponsiveContainer>
						</div>
					</div>
				) : null}

				{reportTab === "profit-loss" ? (
					<div className="grid grid-cols-1 gap-3 text-xs md:grid-cols-3">
						<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3">
							<p className="text-[#6b7280]">Total Income</p>
							<p className="text-lg font-semibold text-[#f1f1f3]">
								{money(toNumber(reportData.totalIncome || 0))}
							</p>
						</div>
						<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3">
							<p className="text-[#6b7280]">Expenses + COGS</p>
							<p className="text-lg font-semibold text-[#f1f1f3]">
								{money(toNumber(reportData.totalExpenses || 0) + toNumber(reportData.cogs || 0))}
							</p>
						</div>
						<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3">
							<p className="text-[#6b7280]">Net Profit</p>
							<p className="text-lg font-semibold text-[#f1f1f3]">
								{money(toNumber(reportData.netProfit || 0))}
							</p>
							<p className="text-[#9ca3af]">
								Gross Margin {toNumber(reportData.grossMarginPercent || 0).toFixed(2)}%
							</p>
						</div>
					</div>
				) : null}

				{reportTab === "inventory" ? (
					<div className="space-y-3 text-xs">
						<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3">
							<p className="text-[#6b7280]">Current Stock Value</p>
							<p className="text-lg font-semibold text-[#f1f1f3]">
								{money(toNumber(reportData.stockValue || 0))}
							</p>
						</div>
						<div className="h-72">
							<ResponsiveContainer width="100%" height="100%">
								<BarChart data={reportData.mostUsedParts || []}>
									<CartesianGrid strokeDasharray="3 3" stroke="#2a2a35" />
									<XAxis dataKey="name" tick={{ fill: "#9ca3af", fontSize: 11 }} />
									<YAxis tick={{ fill: "#9ca3af", fontSize: 11 }} />
									<Tooltip />
									<Bar dataKey="quantityUsed" fill="#6366f1" />
								</BarChart>
							</ResponsiveContainer>
						</div>
						<p className="text-[#9ca3af]">
							Low Stock: {(reportData.lowStockItems || []).length} • Dead Stock:{" "}
							{(reportData.deadStockItems || []).length}
						</p>
					</div>
				) : null}

				{reportTab === "repair-performance" ? (
					<div className="space-y-3 text-xs">
						<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3">
							<p className="text-[#6b7280]">Average Turnaround</p>
							<p className="text-lg font-semibold text-[#f1f1f3]">
								{toNumber(reportData.avgTurnaroundHours || 0).toFixed(2)} hours
							</p>
						</div>
						<div className="space-y-1">
							{(reportData.technicianPerformance || []).map((row: any) => (
								<div
									key={row.technicianId}
									className="rounded border border-[#2a2a35] bg-[#0f0f10] px-3 py-2"
								>
									{row.technicianName}: {row.jobsCompleted} jobs •{" "}
									{toNumber(row.avgTurnaroundHours, 0).toFixed(2)}h avg
								</div>
							))}
						</div>
					</div>
				) : null}
			</div>
		</div>
	);
}

export default memo(ReportsPage);

