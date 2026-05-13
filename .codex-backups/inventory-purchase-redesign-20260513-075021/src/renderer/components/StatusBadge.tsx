import { useLang } from "../hooks/useLang";

type StatusBadgeProps = {
	value: string;
	textsize?: string;
};

const cx = (...classes: Array<string | false | null | undefined>) =>
	classes.filter(Boolean).join(" ");

const STATUS_LABEL_KEYS: Record<string, string> = {
	OK: "status.stockOk",
	LOW: "status.stockLow",
	OUT: "status.stockOut",
};

export default function StatusBadge({ value, textsize }: StatusBadgeProps) {
	const { t } = useLang();
	const colors = (val: string) => {
		switch (val) {
			case "DELIVERED":
			case "PAID":
			case "NORMAL":
			case "OK":
			case "مدفوع":
			case "تم التوصيل":
			case "طبيعي":
				return "bg-[#22c55e]/20 text-[#22c55e]";
			case "READY":
			case "PARTIAL":
			case "LOW":
			case "جزئي":
			case "مستعد":
			case "عالي":
				return "bg-[#f59e0b]/20 text-[#f59e0b]";
			case "CANCELLED":
			case "VOID":
			case "OUT":
			case "URGENT":
			case "ملغي":
			case "مستعجل":
			case "تم الإلغاء":
				return "bg-[#ef4444]/20 text-[#ef4444]";
			default:
				return "bg-[#6366f1]/20 text-[#6366f1]";
		}
	};
	const labelKey = STATUS_LABEL_KEYS[value];
	const label = labelKey ? t(labelKey) : value;
	return (
		<span
			className={cx(
				"rounded px-2 py-1 text-sm! font-extrbold whitespace-nowrap",
				colors(value) as string,
				textsize,
			)}
		>
			{label}
		</span>
	);
}
