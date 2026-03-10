import Store from "electron-store";

const DEFAULT_APP_CONFIG = {
	currencyCode: "EGP",
	currencySymbol: "E£",
	scannerMode: "HID",
	printerMode: "STANDARD",
	thermalPaperSize: "80mm",
	taxEnabled: true,
	taxName: "Sales Tax",
	taxRate: 8.5,
	discountAlertThresholdPercent: 20,
	lowStockDefaultThreshold: 5,
	sessionLockMinutes: 10,
	receiptHeader: "Thank you for choosing PhoneFixPro",
	receiptFooter: "Device issues? We are here to help.",
	receiptShowCashier: true,
	receiptShowCustomer: true,
	reportSchedulerEnabled: false,
	reportSchedulerDaily: true,
	reportSchedulerMonthly: true,
	reportSchedulerPath: "",
	purchasingMonthlyBudget: 0,
};

const appConfigStore = new Store({
	name: "app-config",
	clearInvalidConfig: true,
	defaults: DEFAULT_APP_CONFIG,
});

const asTrimmed = (value) => `${value ?? ""}`.trim();

const asNumber = (value, fallback) => {
	const parsed = Number.parseFloat(`${value ?? ""}`);
	return Number.isFinite(parsed) ? parsed : fallback;
};

const toEnum = (value, allowed, fallback) =>
	allowed.includes(value) ? value : fallback;

export const getAppConfig = () => ({
	...DEFAULT_APP_CONFIG,
	...appConfigStore.store,
});

export const updateAppConfig = (payload = {}) => {
	const current = getAppConfig();
	const nextCurrencyCode = (
		asTrimmed(payload.currencyCode || current.currencyCode).toUpperCase() || "EGP"
	);
	const nextCurrencySymbol =
		asTrimmed(payload.currencySymbol || current.currencySymbol) ||
		(nextCurrencyCode === "EGP" ? "E£" : nextCurrencyCode);
	const next = {
		currencyCode: nextCurrencyCode,
		currencySymbol: nextCurrencySymbol,
		scannerMode: toEnum(payload.scannerMode, ["HID", "WEBCAM"], current.scannerMode),
		printerMode: toEnum(
			payload.printerMode,
			["STANDARD", "THERMAL"],
			current.printerMode,
		),
		thermalPaperSize: toEnum(
			payload.thermalPaperSize,
			["58mm", "80mm"],
			current.thermalPaperSize,
		),
		taxEnabled:
			payload.taxEnabled === undefined
				? current.taxEnabled
				: Boolean(payload.taxEnabled),
		taxName: asTrimmed(payload.taxName || current.taxName) || "Sales Tax",
		taxRate: Math.max(0, asNumber(payload.taxRate, current.taxRate)),
		discountAlertThresholdPercent: Math.max(
			0,
			Math.min(
				100,
				asNumber(
					payload.discountAlertThresholdPercent,
					current.discountAlertThresholdPercent,
				),
			),
		),
		lowStockDefaultThreshold: Math.max(
			1,
			Math.round(asNumber(payload.lowStockDefaultThreshold, current.lowStockDefaultThreshold)),
		),
		sessionLockMinutes: Math.max(
			1,
			Math.round(asNumber(payload.sessionLockMinutes, current.sessionLockMinutes)),
		),
		receiptHeader: asTrimmed(payload.receiptHeader || current.receiptHeader),
		receiptFooter: asTrimmed(payload.receiptFooter || current.receiptFooter),
		receiptShowCashier:
			payload.receiptShowCashier === undefined
				? current.receiptShowCashier
				: Boolean(payload.receiptShowCashier),
		receiptShowCustomer:
			payload.receiptShowCustomer === undefined
				? current.receiptShowCustomer
				: Boolean(payload.receiptShowCustomer),
		reportSchedulerEnabled:
			payload.reportSchedulerEnabled === undefined
				? current.reportSchedulerEnabled
				: Boolean(payload.reportSchedulerEnabled),
		reportSchedulerDaily:
			payload.reportSchedulerDaily === undefined
				? current.reportSchedulerDaily
				: Boolean(payload.reportSchedulerDaily),
		reportSchedulerMonthly:
			payload.reportSchedulerMonthly === undefined
				? current.reportSchedulerMonthly
				: Boolean(payload.reportSchedulerMonthly),
		reportSchedulerPath:
			payload.reportSchedulerPath === undefined
				? current.reportSchedulerPath
				: asTrimmed(payload.reportSchedulerPath),
		purchasingMonthlyBudget: Math.max(
			0,
			asNumber(payload.purchasingMonthlyBudget, current.purchasingMonthlyBudget),
		),
	};

	appConfigStore.set(next);
	return getAppConfig();
};
