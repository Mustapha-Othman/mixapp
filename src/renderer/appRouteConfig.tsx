import type React from "react";
import {
	BarChart3,
	ClipboardList,
	FileText,
	HandCoins,
	Info,
	Package,
	ReceiptText,
	RotateCcw,
	Settings2,
	ShoppingCart,
	Smartphone,
	Users,
	Wrench,
} from "lucide-react";
import type { UserRole } from "../types/database";

export type PageKey =
	| "dashboard"
	| "repairs"
	| "repair-detail"
	| "customers"
	| "inventory"
	| "purchase-orders"
	| "pos"
	| "invoices"
	| "refunds"
	| "expenses"
	| "debts"
	| "electronic-services"
	| "reports"
	| "settings"
	| "about";

export type TopLevelPageKey =
	| "dashboard"
	| "repairs"
	| "inventory"
	| "customers"
	| "pos"
	| "invoices"
	| "expenses"
	| "debts"
	| "electronic-services"
	| "reports"
	| "settings"
	| "about";

export const PAGE_PATHS: Record<PageKey, string> = {
	dashboard: "/dashboard",
	repairs: "/repairs",
	"repair-detail": "/repair-detail",
	customers: "/customers",
	inventory: "/inventory",
	"purchase-orders": "/purchase-orders",
	pos: "/pos",
	invoices: "/invoices",
	refunds: "/refunds",
	expenses: "/expenses",
	debts: "/debts",
	"electronic-services": "/electronic-services",
	reports: "/reports",
	settings: "/settings",
	about: "/about",
};

export const PATH_PAGES = Object.fromEntries(Object.entries(PAGE_PATHS).map(([page, path]) => [path, page])) as Record<
	string,
	PageKey
>;

export const resolveRoutePath = (pathname: string, hash: string) => {
	if (pathname && pathname !== "/") {
		return pathname;
	}
	if (hash.startsWith("#/")) {
		const [hashPath] = hash.slice(1).split("?");
		return hashPath || "/";
	}
	return pathname || "/";
};

export const NAV_ITEMS: Array<{
	key: PageKey;
	labelKey: string;
	icon: React.ReactNode;
}> = [
	{
		key: "dashboard",
		labelKey: "nav.dashboard",
		icon: <BarChart3 className="h-6 w-6" />,
	},
	{
		key: "repairs",
		labelKey: "nav.repairs",
		icon: <Wrench className="h-6 w-6" />,
	},
	{
		key: "customers",
		labelKey: "nav.customers",
		icon: <Users className="h-6 w-6" />,
	},
	{
		key: "inventory",
		labelKey: "nav.inventory",
		icon: <Package className="h-6 w-6" />,
	},
	{
		key: "pos",
		labelKey: "nav.pos",
		icon: <ShoppingCart className="h-6 w-6" />,
	},
	{
		key: "invoices",
		labelKey: "nav.invoices",
		icon: <ReceiptText className="h-6 w-6" />,
	},
	{
		key: "refunds",
		labelKey: "nav.refunds",
		icon: <RotateCcw className="h-6 w-6" />,
	},
	{
		key: "expenses",
		labelKey: "nav.expenses",
		icon: <ClipboardList className="h-6 w-6" />,
	},
	{
		key: "debts",
		labelKey: "nav.debts",
		icon: <HandCoins className="h-6 w-6" />,
	},
	{
		key: "electronic-services",
		labelKey: "nav.electronicServices",
		icon: <Smartphone className="h-6 w-6" />,
	},
	{
		key: "reports",
		labelKey: "nav.reports",
		icon: <FileText className="h-6 w-6" />,
	},
	{
		key: "settings",
		labelKey: "nav.settings",
		icon: <Settings2 className="h-6 w-6" />,
	},
	{
		key: "about",
		labelKey: "nav.about",
		icon: <Info className="h-6 w-6" />,
	},
];

export const ROLE_PAGE_ACCESS: Record<UserRole, PageKey[]> = {
	ADMIN: [
		"dashboard",
		"repairs",
		"repair-detail",
		"customers",
		"inventory",
		"purchase-orders",
		"pos",
		"invoices",
		"refunds",
		"expenses",
		"debts",
		"electronic-services",
		"reports",
		"settings",
		"about",
	],
	CASHIER: [
		"dashboard",
		"customers",
		"inventory",
		"pos",
		"invoices",
		"refunds",
		"debts",
		"electronic-services",
		"reports",
		"about",
	],
	TECHNICIAN: ["dashboard", "repairs", "repair-detail", "customers", "inventory", "debts", "reports", "about"],
};
