import { memo } from "react";

type ToastType = "success" | "error" | "info";

type ToastItem = {
	id: number;
	type: ToastType;
	message: string;
};

type ToastStackProps = {
	toasts: ToastItem[];
};

const cx = (...classes: Array<string | false | null | undefined>) =>
	classes.filter(Boolean).join(" ");

function ToastStack({ toasts }: ToastStackProps) {
	return (
		<div className="fixed left-1/2 top-10 -translate-x-1/2  z-70 space-y-2">
			{toasts.map((toast) => (
				<div
					key={toast.id}
					className={cx(
						"rounded-md border px-3 py-2 text-xl shadow-lg",
						toast.type === "success"
							? "border-[#22c55e]/40 bg-[#22c55e]/10 text-[#22c55e]"
							: toast.type === "error"
								? "border-[#ef4444]/40 bg-[#ef4444]/10 text-[#ef4444]"
								: "border-[#6366f1]/40 bg-[#6366f1]/10 text-[#c7d2fe]",
					)}
				>
					{toast.message}
				</div>
			))}
		</div>
	);
}

export default memo(ToastStack);
