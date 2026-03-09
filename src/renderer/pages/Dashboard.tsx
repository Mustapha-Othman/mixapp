import { memo } from "react";
import {
	AlertTriangle,
	CircleDollarSign,
	ClipboardList,
	Hammer,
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

	const { money, safeDateLabel, t } = useAppActionsStore(
		useShallow((state) => ({
			money: state.actions.money,
			safeDateLabel: state.actions.safeDateLabel,
			t: state.actions.t,
		})),
	);

	if (!dashboard) {
		return null;
	}

	const itemStatus = (value: string) => {
		switch (value) {
			case "RECEIVED":
				return t("RECEIVED.devices");
			case "DIAGNOSING":
				return t("DIAGNOSING.devices");
			case "WAITING_PARTS":
				return t("WAITING_PARTS.devices");
			case "IN_REPAIR":
				return t("IN_REPAIR.devices");
			case "READY":
				return t("READY.devices");
			case "DELIVERED":
				return t("DELIVERED.devices");
			case "CANCELLED":
				return t("CANCELLED.devices");
			default:
				return value;
		}
	};

	return (
		<div className="space-y-5 animate-page">
			<div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<div className="flex items-center justify-between text-[#6b7280]">
						<span className="text-xs">Today's Revenue</span>
						<CircleDollarSign className="h-4 w-4 text-[#22c55e]" />
					</div>
					<div className="mt-2 text-xl font-semibold text-[#f1f1f3]">
						{money(dashboard.kpis.todayRevenue)}
					</div>
				</div>
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<div className="flex items-center justify-between text-[#6b7280]">
						<span className="text-xs">Open Repairs</span>
						<Hammer className="h-4 w-4 text-[#6366f1]" />
					</div>
					<div className="mt-2 text-xl font-semibold text-[#f1f1f3]">
						{dashboard.kpis.openRepairs}
					</div>
				</div>
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<div className="flex items-center justify-between text-[#6b7280]">
						<span className="text-xs">Ready for Pickup</span>
						<ClipboardList className="h-4 w-4 text-[#f59e0b]" />
					</div>
					<div className="mt-2 text-xl font-semibold text-[#f1f1f3]">
						{dashboard.kpis.readyForPickup}
					</div>
				</div>
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<div className="flex items-center justify-between text-[#6b7280]">
						<span className="text-xs">Low Stock Items</span>
						<AlertTriangle className="h-4 w-4 text-[#ef4444]" />
					</div>
					<div className="mt-2 text-xl font-semibold text-[#f1f1f3]">
						{dashboard.kpis.lowStockItems}
					</div>
				</div>
			</div>

			<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
				<h3 className="mb-3 text-sm font-semibold text-[#f1f1f3]">
					Repair Status Pipeline
				</h3>
				<div className="grid grid-cols-2 gap-2 md:grid-cols-4 lg:grid-cols-7">
					{dashboard.repairPipeline.map((item: any) => (
						<div
							key={item.status}
							className="rounded-lg border border-[#2a2a35] bg-[#0f0f10] p-3 text-center"
						>
							<p className="text-[12px] font-normal text-[#6b7280]">
								{`${t("devices.devices")} ${itemStatus(item.status)}`}
							</p>
							<p className="mt-1 text-3xl font-semibold text-[#f1f1f3]">
								{item.count}
							</p>
						</div>
					))}
				</div>
			</div>

			<div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4 xl:col-span-2">
					<h3 className="mb-2 text-sm font-semibold text-[#f1f1f3]">
						Revenue vs Expenses (30 days)
					</h3>
					<div className="h-72">
						<ResponsiveContainer width="100%" height="100%">
							<LineChart data={dashboard.revenueChart}>
								<CartesianGrid strokeDasharray="3 3" stroke="#2a2a35" />
								<XAxis dataKey="date" tick={{ fill: "#9ca3af", fontSize: 11 }} />
								<YAxis tick={{ fill: "#9ca3af", fontSize: 11 }} />
								<Tooltip
									contentStyle={{
										background: "#0f0f10",
										border: "1px solid #2a2a35",
										color: "#f1f1f3",
									}}
								/>
								<Line type="monotone" dataKey="income" stroke="#6366f1" strokeWidth={2} />
								<Line type="monotone" dataKey="expenses" stroke="#ef4444" strokeWidth={2} />
							</LineChart>
						</ResponsiveContainer>
					</div>
				</div>
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<h3 className="mb-2 text-sm font-semibold text-[#f1f1f3]">
						Recent Activity
					</h3>
					<div className="space-y-2">
						{dashboard.recentActivity.map((activity: any, index: number) => (
							<div
								key={`${activity.timestamp}-${index}`}
								className="rounded-lg border border-[#2a2a35] bg-[#0f0f10] px-3 py-2"
							>
								<p className="text-xs font-medium text-[#f1f1f3]">
									{activity.title}
								</p>
								<p className="text-[11px] text-[#6b7280]">
									{activity.subtitle}
								</p>
								<p className="text-[10px] text-[#6b7280]">
									{safeDateLabel(activity.timestamp)}
								</p>
							</div>
						))}
					</div>
				</div>
			</div>

			<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
				<h3 className="mb-2 text-sm font-semibold text-[#f1f1f3]">
					Top Selling Items (This Month)
				</h3>
				<div className="h-72">
					<ResponsiveContainer width="100%" height="100%">
						<BarChart data={dashboard.topSellingItems}>
							<CartesianGrid strokeDasharray="3 3" stroke="#2a2a35" />
							<XAxis dataKey="name" tick={{ fill: "#9ca3af", fontSize: 11 }} />
							<YAxis tick={{ fill: "#9ca3af", fontSize: 11 }} />
							<Tooltip
								contentStyle={{
									background: "#0f0f10",
									border: "1px solid #2a2a35",
									color: "#f1f1f3",
								}}
							/>
							<Bar dataKey="revenue" fill="#6366f1" radius={[4, 4, 0, 0]} />
						</BarChart>
					</ResponsiveContainer>
				</div>
			</div>
		</div>
	);
}

export default memo(DashboardPage);

