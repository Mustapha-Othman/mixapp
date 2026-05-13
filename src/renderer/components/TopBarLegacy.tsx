import { Cog, Lock, MoonIcon, Search, Sun, User2, X } from "lucide-react";
import type { ReactNode, RefObject } from "react";
import { memo } from "react";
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

const NAV_COLORS: Record<string, string> = {
	dashboard: "#1e40af",
	repairs: "#c2410c",
	customers: "#166534",
	inventory: "#6d28d9",
	"purchase-orders": "#0f766e",
	pos: "#be185d",
	invoices: "#0e7490",
	refunds: "#7f1d1d",
	expenses: "#7c2d12",
	debts: "#0f766e",
	reports: "#1e3a8a",
	settings: "#334155",
};

const normalizeHexColor = (color: string) => {
	const value = `${color || ""}`.trim().replace("#", "");
	if (value.length === 3 && /^[0-9a-fA-F]{3}$/.test(value)) {
		return value
			.split("")
			.map((char) => `${char}${char}`)
			.join("")
			.toLowerCase();
	}
	if (/^[0-9a-fA-F]{6}$/.test(value)) {
		return value.toLowerCase();
	}
	return "334155";
};

const hexToRgb = (color: string) => {
	const value = normalizeHexColor(color);
	return {
		r: Number.parseInt(value.slice(0, 2), 16),
		g: Number.parseInt(value.slice(2, 4), 16),
		b: Number.parseInt(value.slice(4, 6), 16),
	};
};

const toLinearChannel = (channel: number) => {
	const normalized = channel / 255;
	return normalized <= 0.03928
		? normalized / 12.92
		: ((normalized + 0.055) / 1.055) ** 2.4;
};

const getRelativeLuminance = (color: string) => {
	const { r, g, b } = hexToRgb(color);
	return (
		0.2126 * toLinearChannel(r) +
		0.7152 * toLinearChannel(g) +
		0.0722 * toLinearChannel(b)
	);
};

const getContrastRatio = (foreground: string, background: string) => {
	const light = Math.max(
		getRelativeLuminance(foreground),
		getRelativeLuminance(background),
	);
	const dark = Math.min(
		getRelativeLuminance(foreground),
		getRelativeLuminance(background),
	);
	return (light + 0.05) / (dark + 0.05);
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
	return hslToHex(hue, 70, 34);
};

const getNavColor = (key: string) =>
	NAV_COLORS[key] || getGeneratedNavColor(key);

const getReadableTextColor = (background: string) => {
	const lightText = "#ffffff";
	const darkText = "#020617";
	return getContrastRatio(lightText, background) >=
		getContrastRatio(darkText, background)
		? lightText
		: darkText;
};

function TopBar({
	title,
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
	const { uiTheme, setUiTheme } = useUiStore(
		useShallow((state) => ({
			uiTheme: state.uiTheme,
			setUiTheme: state.setUiTheme,
		})),
	);

	return (
		<>
			<aside className="border-b border-[#2a2a35] bg-white dark:bg-[#1a1a1f]/95 px-4 py-2">
				<div className="flex items-center gap-2 px-2 pb-0">
					{/* <Cog className="h-5 w-5 text-[#6366f1]" /> */}
					<img src="icons/png/256x256.png" alt="Logo" className="h-12 w-12" />
					<div className="flex-1">
						<p className="text-lg font-bold text-main">{t("app.title")}</p>
						<p className="text-xs text-[#6b7280] dark:text-white">
							{t("brand.subtitle")}
						</p>
					</div>
					<button
						type="button"
						onClick={() =>
							setUiTheme((prev) => (prev === "dark" ? "light" : "dark"))
						}
						className="flex items-center gap-1 rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2.5 text-xs text-[#f1f1f3]"
						title={t("settings.theme")}
						aria-label={t("settings.theme")}
					>
						{uiTheme === "dark" ? (
							<Sun className="h-4 w-4 text-yellow-300 fill-yellow-300" />
						) : (
							<MoonIcon className="h-4 w-4 text-blue-600 fill-blue-600" />
						)}
					</button>
					<button
						type="button"
						className="flex justify-center items-center gap-1"
					>
						<User2 className="w-4 h-4" />
						<span className="text-xs">
							{authUser.displayName || authUser.username} - {authUser.role}
						</span>
					</button>
					<button
						type="button"
						onClick={onLogout}
						className="rounded-md bg-red-900 border border-[#2a2a35] px-5 py-2 text-sm! text-white"
					>
						{t("logout.button")}
					</button>
					<button
						type="button"
						onClick={onLock}
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-2 text-sm! text-[#f1f1f3]"
						title={t("auth.lockScreen")}
					>
						<span className="flex items-center gap-1">
							<Lock className="h-4 w-4" />
							{/* {t("auth.lockScreen")} */}
						</span>
					</button>
				</div>
			</aside>
			<header className="sticky flex flex-col gap-5 top-0 z-20 border-b border-[#2a2a35] bg-[#0f0f10]/95 pt-3 backdrop-blur">
				<div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-11 px-6">
					{items.map((item) => {
						const buttonColor = getNavColor(item.key);
						const textColor = getReadableTextColor(buttonColor);
						const activeBorderColor =
							textColor === "#020617" ? "#ffffff" : "#d0d0d0";
						return (
							<button
								key={item.key}
								type="button"
								onClick={() => onSelect(item.key)}
								className={cx(
									"relative flex flex-col w-full justify-center items-center gap-2 rounded-2xl border px-3 drop-shadow-xs drop-shadow-black/40 text-center font-medium transition-all duration-150 py-4",
									activePage === item.key
										? "bg-black! dark:bg-main-black/90! dark:border-gray-600! border-main-black!"
										: "hover:brightness-110 bg-main",
								)}
								style={{
									backgroundColor: buttonColor,
									borderColor:
										activePage === item.key ? activeBorderColor : "#00000033",
									color: textColor,
								}}
							>
								{item.icon}
								<span className="text-md! font-bold xl:text-md 2xl:text-md">
									{t(item.labelKey)}
								</span>
								{item.key === "inventory" && lowStockCount > 0 ? (
									<span
										className={cx(
											"absolute top-2 size-6 flex items-center left-2 rounded-full bg-yellow-400 p-0! justify-center text-xs! text-yellow-900 font-bold!",
											isArabic ? "mr-auto" : "ml-auto",
										)}
									>
										{lowStockCount}
									</span>
								) : null}
							</button>
						);
					})}
				</div>
				<div className="flex items-center gap-3 bg-main/5 border-t border-gray-300 dark:border-gray-800 pt-3 px-6 pb-3">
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
		</>
	);
}

export default memo(TopBar);
