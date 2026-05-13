import {
	ArrowDownRight,
	ArrowUpRight,
	type LucideIcon,
} from "lucide-react";
import { memo, type ReactNode } from "react";

export type DashboardIcon = LucideIcon;

const toNumber = (value: unknown, fallback = 0) => {
	const parsed = Number.parseFloat(`${value ?? ""}`);
	return Number.isFinite(parsed) ? parsed : fallback;
};

const formatPercent = (value: number) =>
	`${value >= 0 ? "+" : ""}${toNumber(value, 0).toFixed(1)}%`;

export const Section = memo(function Section({
	title,
	subtitle,
	icon: Icon,
	children,
	action,
	className = "",
}: {
	title: string;
	subtitle?: string;
	icon: DashboardIcon;
	children: ReactNode;
	action?: ReactNode;
	className?: string;
}) {
	return (
		<section
			className={`rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm ${className}`}
		>
			<div className="mb-4 flex items-start justify-between gap-3">
				<div className="flex min-w-0 items-center gap-3">
					<span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg)]">
						<Icon className="h-5 w-5 text-[#6366f1]" />
					</span>
					<div className="min-w-0">
						<h2 className="truncate text-base font-bold text-[var(--text)]">
							{title}
						</h2>
						{subtitle ? (
							<p className="mt-0.5 text-xs text-[var(--subtle)]">{subtitle}</p>
						) : null}
					</div>
				</div>
				{action}
			</div>
			{children}
		</section>
	);
});

export const MetricCard = memo(function MetricCard({
	title,
	value,
	change,
	icon: Icon,
	color,
	helper,
}: {
	title: string;
	value: string | number;
	change?: number | null;
	icon: DashboardIcon;
	color: string;
	helper?: string;
}) {
	const isPositive = toNumber(change, 0) >= 0;
	const TrendIcon = isPositive ? ArrowUpRight : ArrowDownRight;
	return (
		<div className="group rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-[#6366f1]/50">
			<div className="flex items-start justify-between gap-3">
				<div className="min-w-0">
					<p className="text-xs font-semibold uppercase text-[var(--muted)]">
						{title}
					</p>
					<p className="mt-2 truncate text-2xl font-black text-[var(--text)]">
						{value}
					</p>
				</div>
				<span
					className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg"
					style={{ backgroundColor: `${color}1a`, color }}
				>
					<Icon className="h-5 w-5" />
				</span>
			</div>
			<div className="mt-3 flex min-h-6 items-center justify-between gap-2 text-xs">
				{typeof change === "number" ? (
					<span
						className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 font-bold ${
							isPositive
								? "border-[#22c55e]/35 bg-[#22c55e]/10 text-[#16a34a] dark:text-[#86efac]"
								: "border-[#ef4444]/35 bg-[#ef4444]/10 text-[#dc2626] dark:text-[#fca5a5]"
						}`}
					>
						<TrendIcon className="h-3.5 w-3.5" />
						{formatPercent(change)}
					</span>
				) : (
					<span />
				)}
				{helper ? (
					<span className="truncate text-[var(--subtle)]">{helper}</span>
				) : null}
			</div>
		</div>
	);
});

export const EmptyState = memo(function EmptyState({ text }: { text: string }) {
	return (
		<div className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--bg)] px-3 py-6 text-center text-sm text-[var(--subtle)]">
			{text}
		</div>
	);
});
