import { Search, X } from "lucide-react";
import type { RefObject } from "react";
import { memo } from "react";
import { useShallow } from "zustand/react/shallow";
import { useUiStore } from "../stores/uiStore";

type TopBarProps = {
	title: string;
	searchPlaceholder: string;
	isArabic: boolean;
	searchInputRef: RefObject<HTMLInputElement | null>;
	onSearchChange: (value: string) => void;
};

const cx = (...classes: Array<string | false | null | undefined>) =>
	classes.filter(Boolean).join(" ");

function TopBar({
	title,
	searchPlaceholder,
	isArabic,
	searchInputRef,
	onSearchChange,
}: TopBarProps) {
	const { topSearch, setTopSearch } = useUiStore(
		useShallow((state) => ({
			topSearch: state.topSearch,
			setTopSearch: state.setTopSearch,
		})),
	);
	const hasSearchValue = topSearch.length > 0;

	const clearSearch = () => {
		setTopSearch("");
		onSearchChange("");
		searchInputRef.current?.focus();
	};

	return (
		<header className="sticky top-0 z-20 border-b border-[#2a2a35] bg-[#0f0f10]/95 px-6 py-3 backdrop-blur">
			<div className="flex items-center gap-3">
				<h1 className="min-w-[180px] text-xl text-main dark:text-yellow-400 font-semibold">
					{title}
				</h1>
				<div className="max-w-xl flex-1">
					<div className="relative">
						<Search
							className={cx(
								"pointer-events-none absolute font-extrabold stroke-3! top-3 h-6 w-6 text-[#6b7280]",
								isArabic ? "right-3" : "left-3",
							)}
						/>
							<input
								id="topbar-search"
								aria-label={searchPlaceholder}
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
									isArabic ? "pr-10 pl-10" : "pl-10 pr-10",
								)}
							/>
							{hasSearchValue ? (
								<button
									type="button"
									onClick={clearSearch}
									aria-label="Clear search"
									className={cx(
										"absolute top-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center rounded-md text-[#9ca3af] transition hover:bg-[#2a2a35] hover:text-[#f1f1f3]",
										isArabic ? "left-2" : "right-2",
									)}
								>
									<X className="h-4 w-4" />
								</button>
							) : null}
						</div>
					</div>
				</div>
		</header>
	);
}

export default memo(TopBar);
