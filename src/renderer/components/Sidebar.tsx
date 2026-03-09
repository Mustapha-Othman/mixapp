import { memo } from "react";
import { Cog } from "lucide-react";
import type { ReactNode } from "react";

type NavItem = {
	key: string;
	labelKey: string;
	icon: ReactNode;
};

type SidebarProps = {
	items: NavItem[];
	activePage: string;
	isArabic: boolean;
	lowStockCount: number;
	authUser: {
		username: string;
		displayName: string | null;
		role: string;
	};
	onSelect: (page: string) => void;
	onLogout: () => void;
	t: (key: string) => string;
};

const cx = (...classes: Array<string | false | null | undefined>) =>
	classes.filter(Boolean).join(" ");

const NAV_COLORS: Record<string, string> = {
	dashboard: "#0284c7",
	repairs: "#ea580c",
	customers: "#16a34a",
	inventory: "#d97706",
	pos: "#0d9488",
	invoices: "#7c3aed",
	expenses: "#dc2626",
	reports: "#0f766e",
	settings: "#475569",
};

const toAlphaColor = (hexColor: string, alphaHex: string) =>
	`${hexColor}${alphaHex}`;

function Sidebar({
	items,
	activePage,
	isArabic,
	lowStockCount,
	authUser,
	onSelect,
	onLogout,
	t,
}: SidebarProps) {
	return (
		<aside className="border-b border-[#2a2a35] bg-[#1a1a1f] px-4 py-3">
			<div className="mb-3 flex items-center gap-2 px-2">
				<Cog className="h-5 w-5 text-[#6366f1]" />
				<div className="flex-1">
					<p className="text-sm font-semibold">PhoneFixPro</p>
					<p className="text-[11px] text-[#6b7280]">{t("brand.subtitle")}</p>
				</div>
				<button
					type="button"
					onClick={onLogout}
					className="rounded-md bg-red-900 border border-[#2a2a35] px-5 py-2 text-sm! text-white"
				>
					{t("logout.button")}
				</button>
			</div>
			<div className="mb-3 rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-[11px] text-[#9ca3af]">
				<p className="font-medium text-[#f1f1f3]">
					{authUser.displayName || authUser.username}
				</p>
				<p>{authUser.role}</p>
			</div>
			<div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9">
				{items.map((item) => (
					<button
						key={item.key}
						type="button"
						onClick={() => onSelect(item.key)}
						className={cx(
							"flex w-full justify-center items-center gap-2 rounded-2xl border px-3 py-5 text-center font-medium transition-colors",
							activePage === item.key
								? "text-white shadow-[0_0_0_1px_rgba(255,255,255,0.1)]"
								: "text-[#f1f1f3] hover:brightness-110",
						)}
						style={{
							backgroundColor:
								activePage === item.key
									? NAV_COLORS[item.key] || "#334155"
									: toAlphaColor(NAV_COLORS[item.key] || "#334155", "26"),
							borderColor: NAV_COLORS[item.key] || "#334155",
						}}
					>
						{item.icon}
						<span className="text-[1.3rem]">{t(item.labelKey)}</span>
						{item.key === "inventory" && lowStockCount > 0 ? (
							<span
								className={cx(
									"rounded-full bg-black/20 px-2 py-0.5 text-[10px] text-white",
									isArabic ? "mr-auto" : "ml-auto",
								)}
							>
								{lowStockCount}
							</span>
						) : null}
					</button>
				))}
			</div>
		</aside>
	);
}

export default memo(Sidebar);
