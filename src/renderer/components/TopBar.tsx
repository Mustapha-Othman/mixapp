import {
	CalendarDays,
	Globe2,
	Lock,
	LogOut,
	MoonIcon,
	RefreshCw,
	Search,
	Sun,
	User2,
	X,
} from "lucide-react";
import type { ReactNode, RefObject } from "react";
import { memo, useEffect, useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { useLang } from "../hooks/useLang";
import { useUiStore } from "../stores/uiStore";

type TopBarProps = {
	title: string;
	searchPlaceholder: string;
	isArabic: boolean;
	searchInputRef: RefObject<HTMLInputElement | null>;
	onSearchChange: (value: string) => void;
	items: NavItem[];
	activePage: string;
	lowStockCount: number;
	authUser: {
		username: string;
		displayName: string | null;
		role: string;
	};
	onSelect: (page: string) => void;
	onLock: () => void;
	onLogout: () => void;
};

type NavItem = {
	key: string;
	labelKey: string;
	icon: ReactNode;
};

const cx = (...classes: Array<string | false | null | undefined>) =>
	classes.filter(Boolean).join(" ");

const NAV_ACCENTS: Record<string, string> = {
	dashboard: "#2563eb",
	repairs: "#ea580c",
	customers: "#16a34a",
	inventory: "#7c3aed",
	"purchase-orders": "#0d9488",
	pos: "#db2777",
	invoices: "#0891b2",
	refunds: "#dc2626",
	expenses: "#d97706",
	debts: "#0f766e",
	reports: "#4f46e5",
	settings: "#656d4a",
};

const hashString = (value: string) => {
	let hash = 0;
	for (let i = 0; i < value.length; i += 1) {
		hash = (hash << 5) - hash + value.charCodeAt(i);
		hash |= 0;
	}
	return Math.abs(hash);
};

const hslToHex = (h: number, s: number, l: number) => {
	const hue = ((h % 360) + 360) % 360;
	const saturation = Math.max(0, Math.min(100, s)) / 100;
	const lightness = Math.max(0, Math.min(100, l)) / 100;
	const c = (1 - Math.abs(2 * lightness - 1)) * saturation;
	const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
	const m = lightness - c / 2;
	let rPrime = 0;
	let gPrime = 0;
	let bPrime = 0;
	if (hue < 60) {
		rPrime = c;
		gPrime = x;
	} else if (hue < 120) {
		rPrime = x;
		gPrime = c;
	} else if (hue < 180) {
		gPrime = c;
		bPrime = x;
	} else if (hue < 240) {
		gPrime = x;
		bPrime = c;
	} else if (hue < 300) {
		rPrime = x;
		bPrime = c;
	} else {
		rPrime = c;
		bPrime = x;
	}
	const toHex = (value: number) =>
		Math.round((value + m) * 255)
			.toString(16)
			.padStart(2, "0");
	return `#${toHex(rPrime)}${toHex(gPrime)}${toHex(bPrime)}`;
};

const getGeneratedNavColor = (key: string) => {
	const hash = hashString(key || "page");
	const hue = hash % 360;
	return hslToHex(hue, 64, 43);
};

const getNavColor = (key: string) =>
	NAV_ACCENTS[key] || getGeneratedNavColor(key);

function TopBar({
	// title,
	searchPlaceholder,
	isArabic,
	searchInputRef,
	onSearchChange,
	items,
	activePage,
	lowStockCount,
	authUser,
	onSelect,
	onLock,
	onLogout,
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
	const { t } = useLang();
	const { uiTheme, uiLanguage, setUiTheme, setUiLanguage } = useUiStore(
		useShallow((state) => ({
			uiTheme: state.uiTheme,
			uiLanguage: state.uiLanguage,
			setUiTheme: state.setUiTheme,
			setUiLanguage: state.setUiLanguage,
		})),
	);
	const [now, setNow] = useState(() => new Date());
	const todayText = useMemo(
		() =>
			new Intl.DateTimeFormat(uiLanguage === "ar" ? "ar-EG" : "en-EG", {
				weekday: "long",
				day: "numeric",
				month: "long",
				year: "numeric",
			}).format(now),
		[now, uiLanguage],
	);
	const roleLabel =
		authUser.role === "ADMIN"
			? t("settings.adminRole")
			: authUser.role === "CASHIER"
				? t("settings.cashierRole")
				: authUser.role === "TECHNICIAN"
					? t("settings.technicianRole")
					: authUser.role;
	const quickDateLabel = uiLanguage === "ar" ? "اليوم" : "Today";
	const clearSearchLabel = uiLanguage === "ar" ? "مسح البحث" : "Clear search";
	const languageLabel = uiLanguage === "ar" ? "العربية" : "English";
	const forceReloadLabel =
		uiLanguage === "ar" ? "إعادة تحميل البرنامج" : "Force reload";

	useEffect(() => {
		const intervalId = window.setInterval(() => setNow(new Date()), 60_000);
		return () => window.clearInterval(intervalId);
	}, []);

	return (
		<>
			<header className="border-b border-(--border) bg-(--surface)/95 shadow-sm">
				<div className="flex min-h-14.5 items-center justify-between gap-3 px-5 py-2">
					<div className="flex min-w-51.25 items-center gap-3">
						<img
							src="icons/png/256x256.png"
							alt="Logo"
							className="h-10 w-10 shrink-0 rounded-lg"
						/>
						<div className="min-w-0">
							<p className="truncate text-sm! font-bold text-(--text)">
								{t("app.title")}
							</p>
							<p className="truncate text-[11px]! leading-4 text-(--muted)">
								{t("brand.subtitle")}
							</p>
						</div>
					</div>

					<div className="flex shrink-0 items-center gap-2">
						<button
							type="button"
							onClick={() => window.location.reload()}
							className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-(--border) bg-(--bg)/60 text-(--text) hover:bg-main/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/60"
							title={forceReloadLabel}
							aria-label={forceReloadLabel}
						>
							<RefreshCw className="h-4 w-4 text-main" />
						</button>
						<button
							type="button"
							onClick={() =>
								setUiTheme((prev) => (prev === "dark" ? "light" : "dark"))
							}
							className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-(--border) bg-(--bg)/60 text-(--text) hover:bg-main/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/60"
							title={t("settings.theme")}
							aria-label={t("settings.theme")}
						>
							{uiTheme === "dark" ? (
								<Sun className="h-4 w-4 fill-yellow-300 text-yellow-300" />
							) : (
								<MoonIcon className="h-4 w-4 fill-blue-600 text-blue-600" />
							)}
						</button>
						<button
							type="button"
							onClick={() =>
								setUiLanguage((prev) => (prev === "ar" ? "en" : "ar"))
							}
							className="inline-flex h-10 items-center gap-2 rounded-md border border-(--border) bg-(--bg)/60 px-3 text-xs! font-semibold text-(--text) hover:bg-main/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/60"
							title={t("settings.language")}
							aria-label={t("settings.language")}
						>
							<Globe2 className="h-4 w-4 text-main" />
							<span>{languageLabel}</span>
						</button>
						<button
							type="button"
							onClick={onLock}
							className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-(--border) bg-(--bg)/60 text-(--text) hover:bg-main/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/60"
							title={t("auth.lockScreen")}
							aria-label={t("auth.lockScreen")}
						>
							<Lock className="h-4 w-4" />
						</button>
						<button
							type="button"
							onClick={onLogout}
							className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-red-500/30 bg-red-500/10 text-red-500 hover:bg-red-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/50"
							title={t("logout.button")}
							aria-label={t("logout.button")}
						>
							<LogOut className="h-4 w-4" />
						</button>
					</div>
				</div>
			</header>

			<div className="sticky top-0 z-20 border-b border-(--border) bg-(--surface)/95 shadow-sm backdrop-blur">
				<nav
					aria-label="Primary"
					className="grid grid-flow-col auto-cols-[minmax(118px,1fr)] gap-2 overflow-x-auto bg-(--bg)/25 px-5 py-2"
				>
					{items.map((item) => {
						const accent = getNavColor(item.key);
						const isActive = activePage === item.key;
						return (
							<button
								key={item.key}
								type="button"
								onClick={() => onSelect(item.key)}
								className={cx(
									"relative flex flex-col h-11 min-w-29.5 items-center justify-center rounded-xl border px-3 text-md! font-semibold transition py-10 shadow-sm shadow-black/50",
									"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/60",
									isActive
										? "text-white shadow-sm bg-gray-800 border-black dark:bg-gray-500 dark:border-gray-700"
										: "text-white text-shadow-sm hover:brightness-110",
								)}
								style={
									isActive
										? {
												// backgroundColor: "black",
												// borderColor: "black",
												// boxShadow: `0 1px 2px rgb(15 23 42 / 0.24)`,
											}
										: {
												backgroundColor: `${accent}`,
												borderColor: `${accent}`,
											}
								}
							>
								<span
									className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md"
									style={{
										color: isActive ? "#ffffff" : "white",
										// backgroundColor: isActive
										// 	? "rgb(255 255 255 / 0.16)"
										// 	: `${accent}18`,
									}}
								>
									{item.icon}
								</span>
								<div className="whitespace-nowrap">{t(item.labelKey)}</div>
								{item.key === "inventory" && lowStockCount > 0 ? (
									<span className="absolute -top-1 h-6 min-w-6 rounded-full bg-red-400 px-1 text-[11px]! font-bold leading-6 text-white ltr:-right-1 rtl:-left-1">
										{lowStockCount}
									</span>
								) : null}
							</button>
						);
					})}
				</nav>

				<div className="flex min-h-13 items-center gap-3 border-t border-(--border) bg-(--bg)/35 px-5 py-2">
					{/* <div className={cx(isArabic ? "pl-10" : "pr-10")}>
						<h1 className="truncate text-base! font-bold text-(--text)">
							{"بحث ف "}
							{title}
						</h1>
					</div> */}

					<div className="max-w-155 flex-1">
						<div className="relative">
							<Search
								className={cx(
									"pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-(--muted)",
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
									"h-10 w-full rounded-md border border-(--border) bg-(--surface) px-10 text-lg! text-(--text) outline-none placeholder:text-(--muted) hover:border-main/50 focus:border-main focus:ring-2 focus:ring-main/20",
									isArabic ? "pr-10 pl-10" : "pl-10 pr-10",
								)}
							/>
							{hasSearchValue ? (
								<button
									type="button"
									onClick={clearSearch}
									aria-label={clearSearchLabel}
									className={cx(
										"absolute top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-(--muted) transition hover:bg-(--bg) hover:text-(--text) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/60",
										isArabic ? "left-2" : "right-2",
									)}
								>
									<X className="h-4 w-4" />
								</button>
							) : null}
						</div>
					</div>

					<div className="ms-auto flex min-w-0 shrink-0 items-center gap-2">
						<div
							className="flex max-w-85 min-w-0 items-center gap-2 rounded-md border border-(--border) bg-(--surface) px-3 py-2 text-xs! text-(--muted)"
							title={todayText}
						>
							<CalendarDays className="h-4 w-4 text-main" />
							<span className="shrink-0 font-semibold text-(--text)">
								{quickDateLabel}
							</span>
							<span className="truncate whitespace-nowrap">{todayText}</span>
						</div>
						<div className="flex max-w-65 items-center gap-2 rounded-md border border-(--border) bg-(--surface) px-3 py-2">
							<User2 className="h-4 w-4 shrink-0 text-main" />
							<div className="min-w-0">
								<p className="truncate text-xs! font-semibold text-(--text)">
									{authUser.displayName || authUser.username}
								</p>
								<p className="truncate text-[10px]! leading-3 text-(--muted)">
									{roleLabel}
								</p>
							</div>
						</div>
					</div>
				</div>
			</div>
		</>
	);
}

export default memo(TopBar);
