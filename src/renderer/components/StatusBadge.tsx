type StatusBadgeProps = {
	value: string;
	textsize?: string;
};

const cx = (...classes: Array<string | false | null | undefined>) =>
	classes.filter(Boolean).join(" ");

export default function StatusBadge({ value, textsize }: StatusBadgeProps) {
	const color =
		value === "DELIVERED" || value === "PAID"
			? "bg-[#22c55e]/20 text-[#22c55e]"
			: value === "READY" || value === "PARTIAL"
				? "bg-[#f59e0b]/20 text-[#f59e0b]"
				: value === "CANCELLED" || value === "VOID"
					? "bg-[#ef4444]/20 text-[#ef4444]"
					: "bg-[#6366f1]/20 text-[#6366f1]";

	return (
		<span
			className={cx(
				"rounded-full px-2 py-1 text-xs font-medium",
				color,
				textsize,
			)}
		>
			{value}
		</span>
	);
}
