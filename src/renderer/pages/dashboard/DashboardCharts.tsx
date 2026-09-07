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

type RevenueRow = { day: string | number; thisMonth: number; lastMonth: number };
type StatusRow = { name: string; value: number; level: string };
type ProfitRow = { name: string; profit: number; expenses: number };

export function RevenueChart({
	rows,
	textColor,
	gridColor,
	thisLabel,
	lastLabel,
}: {
	rows: RevenueRow[];
	textColor: string;
	gridColor: string;
	thisLabel: string;
	lastLabel: string;
}) {
	return (
		<div className="h-72">
			<ResponsiveContainer width="100%" height="100%">
				<LineChart data={rows}>
					<CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
					<XAxis dataKey="day" tick={{ fill: textColor, fontSize: 12 }} />
					<YAxis tick={{ fill: textColor, fontSize: 12 }} width={48} />
					<Tooltip />
					<Line type="monotone" dataKey="thisMonth" name={thisLabel} stroke="#6366f1" strokeWidth={3} dot={false} />
					<Line type="monotone" dataKey="lastMonth" name={lastLabel} stroke="#22c55e" strokeWidth={2} dot={false} />
				</LineChart>
			</ResponsiveContainer>
		</div>
	);
}

export function StatusPieChart({ rows, colors }: { rows: StatusRow[]; colors: Record<string, string> }) {
	return (
		<div className="h-32">
			<ResponsiveContainer width="100%" height="100%">
				<PieChart>
					<Pie data={rows} innerRadius={36} outerRadius={58} dataKey="value" stroke="none">
						{rows.map((entry) => <Cell key={entry.name} fill={colors[entry.level]} />)}
					</Pie>
				</PieChart>
			</ResponsiveContainer>
		</div>
	);
}

export function ProfitChart({
	rows,
	textColor,
	gridColor,
	profitLabel,
	expensesLabel,
}: {
	rows: ProfitRow[];
	textColor: string;
	gridColor: string;
	profitLabel: string;
	expensesLabel: string;
}) {
	return (
		<div className="h-64">
			<ResponsiveContainer width="100%" height="100%">
				<BarChart data={rows}>
					<CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
					<XAxis dataKey="name" tick={{ fill: textColor, fontSize: 12 }} />
					<YAxis tick={{ fill: textColor, fontSize: 12 }} width={48} />
					<Tooltip />
					<Bar dataKey="profit" name={profitLabel} fill="#22c55e" radius={[6, 6, 0, 0]} />
					<Bar dataKey="expenses" name={expensesLabel} fill="#f59e0b" radius={[6, 6, 0, 0]} />
				</BarChart>
			</ResponsiveContainer>
		</div>
	);
}
