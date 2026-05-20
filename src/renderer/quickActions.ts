export type QuickActionId =
	| "new-maintenance"
	| "new-sale"
	| "new-product"
	| "new-customer"
	| "new-supplier"
	| "new-expense"
	| "new-debt"
	| "new-purchase-order"
	| "open-settings"
	| "open-reports"
	| "focus-search";

export type QuickActionChannel = `quick-action:${QuickActionId}`;

export type QuickActionDefinition = {
	id: QuickActionId;
	channel: QuickActionChannel;
	label: {
		en: string;
		ar: string;
	};
	accelerator: string;
	key: string;
	shift?: boolean;
	alt?: boolean;
	globalWhileTyping?: boolean;
	note?: {
		en: string;
		ar: string;
	};
};

export const QUICK_ACTIONS: QuickActionDefinition[] = [
	{
		id: "new-maintenance",
		channel: "quick-action:new-maintenance",
		label: { en: "New Maintenance Request", ar: "صيانة جديدة" },
		accelerator: "CmdOrCtrl+I",
		key: "i",
	},
	{
		id: "new-debt",
		channel: "quick-action:new-debt",
		label: { en: "New Debt", ar: "دين جديد" },
		accelerator: "CmdOrCtrl+D",
		key: "d",
	},
	{
		id: "new-product",
		channel: "quick-action:new-product",
		label: { en: "New Product", ar: "منتج جديد" },
		accelerator: "CmdOrCtrl+P",
		key: "p",
	},
	{
		id: "new-sale",
		channel: "quick-action:new-sale",
		label: { en: "New Sale", ar: "بيع جديد" },
		accelerator: "CmdOrCtrl+N",
		key: "n",
	},
	{
		id: "new-customer",
		channel: "quick-action:new-customer",
		label: { en: "New Customer", ar: "عميل جديد" },
		accelerator: "CmdOrCtrl+U",
		key: "u",
	},
	{
		id: "new-supplier",
		channel: "quick-action:new-supplier",
		label: { en: "New Supplier", ar: "مورد جديد" },
		accelerator: "CmdOrCtrl+Shift+S",
		key: "s",
		shift: true,
	},
	{
		id: "new-expense",
		channel: "quick-action:new-expense",
		label: { en: "New Expense", ar: "مصروف جديد" },
		accelerator: "CmdOrCtrl+E",
		key: "e",
	},
	{
		id: "new-purchase-order",
		channel: "quick-action:new-purchase-order",
		label: { en: "New Purchase Order", ar: "طلب شراء جديد" },
		accelerator: "CmdOrCtrl+Shift+B",
		key: "b",
		shift: true,
	},
	{
		id: "open-settings",
		channel: "quick-action:open-settings",
		label: { en: "Settings", ar: "الإعدادات" },
		accelerator: "CmdOrCtrl+,",
		key: ",",
		globalWhileTyping: true,
	},
	{
		id: "open-reports",
		channel: "quick-action:open-reports",
		label: { en: "Reports", ar: "التقارير" },
		// CmdOrCtrl+R is reserved by Electron's View > Reload role, so reports use Alt.
		accelerator: "CmdOrCtrl+Alt+R",
		key: "r",
		alt: true,
		globalWhileTyping: true,
		note: {
			en: "CmdOrCtrl+R is kept for Reload.",
			ar: "تم ترك Cmd/Ctrl+R لإعادة التحميل.",
		},
	},
	{
		id: "focus-search",
		channel: "quick-action:focus-search",
		label: { en: "Global Search", ar: "البحث العام" },
		accelerator: "CmdOrCtrl+K",
		key: "k",
		globalWhileTyping: true,
	},
];

export const QUICK_ACTION_BY_CHANNEL = QUICK_ACTIONS.reduce(
	(acc, action) => {
		acc[action.channel] = action;
		return acc;
	},
	{} as Record<QuickActionChannel, QuickActionDefinition>,
);

export const formatShortcut = (
	accelerator: string,
	platform = typeof navigator === "undefined" ? "" : navigator.platform,
) => {
	const isMac = /Mac|iPhone|iPad|iPod/i.test(platform);
	return accelerator
		.replace("CmdOrCtrl", isMac ? "⌘" : "Ctrl")
		.replace("CommandOrControl", isMac ? "⌘" : "Ctrl")
		.replace("Cmd", "⌘")
		.replace("Ctrl", "Ctrl")
		.replace("Alt", isMac ? "⌥" : "Alt")
		.replace("Shift", isMac ? "⇧" : "Shift")
		.replace(/\+/g, isMac ? "" : "+");
};
