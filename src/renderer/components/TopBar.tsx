import { memo } from "react";
import { Bell, Search } from "lucide-react";
import type { RefObject } from "react";
import { useShallow } from "zustand/react/shallow";
import { useOperationsStore } from "../stores/operationsStore";
import { useUiStore } from "../stores/uiStore";
import { toFileImageSrc } from "../utils/fileImageSrc";

type TopBarProps = {
	title: string;
	searchPlaceholder: string;
	isArabic: boolean;
	searchInputRef: RefObject<HTMLInputElement | null>;
	onSearchChange: (value: string) => void;
	t: (key: string) => string;
};

const cx = (...classes: Array<string | false | null | undefined>) =>
	classes.filter(Boolean).join(" ");

function TopBar({
	title,
	searchPlaceholder,
	isArabic,
	searchInputRef,
	onSearchChange,
	t,
}: TopBarProps) {
	const { topSearch, setTopSearch, isLowStockOpen, setIsLowStockOpen } = useUiStore(
		useShallow((state) => ({
			topSearch: state.topSearch,
			setTopSearch: state.setTopSearch,
			isLowStockOpen: state.isLowStockOpen,
			setIsLowStockOpen: state.setIsLowStockOpen,
		})),
	);
	const lowStockItems = useOperationsStore((state) => state.lowStockItems);

	return (
		<header className="sticky top-0 z-20 border-b border-[#2a2a35] bg-[#0f0f10]/95 px-6 py-3 backdrop-blur">
			<div className="flex items-center gap-3">
				<h1 className="min-w-[180px] text-xl font-semibold">{title}</h1>
				<div className="relative max-w-xl flex-1">
					<Search
						className={cx(
							"pointer-events-none absolute font-extrabold stroke-3! top-3 h-6 w-6 text-[#6b7280]",
							isArabic ? "right-3" : "left-3",
						)}
					/>
					<input
						ref={searchInputRef}
						value={topSearch}
						onChange={(event) => {
							const value = event.target.value;
							setTopSearch(value);
							onSearchChange(value);
						}}
						placeholder={searchPlaceholder}
						className={cx(
							"w-full rounded-md border border-[#2a2a35] bg-[#1a1a1f] py-1.5 text-xs text-[#f1f1f3] outline-none",
							isArabic ? "pr-10 pl-3" : "pl-10 pr-3",
						)}
					/>
				</div>
				<button
					type="button"
					onClick={() => setIsLowStockOpen((prev) => !prev)}
					className="relative rounded-md border border-[#2a2a35] p-2"
				>
					<Bell className="h-6 stroke-2 w-6 text-[#f1f1f3]" />
					{lowStockItems.length > 0 ? (
						<span className="absolute -right-1 -top-1 rounded-full bg-[#ef4444] px-1 text-[10px]">
							{lowStockItems.length}
						</span>
					) : null}
				</button>
			</div>
			{isLowStockOpen ? (
				<div className="mt-2 rounded-md border border-[#2a2a35] bg-[#1a1a1f] p-3 text-xs">
					<p className="mb-1 font-semibold">{t("alerts.lowStock")}</p>
					{lowStockItems.length < 1 ? (
						<p className="text-[#6b7280]">{t("alerts.none")}</p>
					) : (
						<div className="space-y-1">
							{lowStockItems.slice(0, 8).map((item) => (
								<div
									key={item.id}
									className="flex items-center gap-2 text-[#9ca3af]"
								>
									{item.imagePath ? (
										<img
											src={toFileImageSrc(item.imagePath) || undefined}
											alt={item.name}
											className="h-6 w-6 rounded border border-[#2a2a35] object-cover"
										/>
									) : (
										<div className="h-6 w-6 rounded border border-dashed border-[#2a2a35]" />
									)}
									<span>
										{item.name} ({item.quantity}/{item.minQuantity})
									</span>
								</div>
							))}
						</div>
					)}
				</div>
			) : null}
		</header>
	);
}

export default memo(TopBar);
