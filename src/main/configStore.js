import Store from "electron-store";

const DEFAULT_APP_CONFIG = {
	currencyCode: "EGP",
	currencySymbol: "E£",
	scannerMode: "HID",
	printerMode: "STANDARD",
	preferredPrinterName: "",
	thermalPaperSize: "80mm",
	taxEnabled: true,
	taxName: "Sales Tax",
	taxRate: 14,
	discountAlertThresholdPercent: 20,
	lowStockDefaultThreshold: 5,
	sessionAutoLockEnabled: false,
	sessionLockMinutes: 10,
	receiptHeader: "شكرا لاستخدامك Uno Lite System",
	receiptFooter: "Device issues? We are here to help.",
	receiptShowCashier: true,
	receiptShowCustomer: true,
	reportSchedulerEnabled: false,
	reportSchedulerDaily: true,
	reportSchedulerMonthly: true,
	reportSchedulerPath: "",
	databaseBackupFolderPath: "",
	databaseAutoBackupOnClose: false,
	databaseBackupReminderEnabled: true,
	databaseBackupReminderDays: 7,
	databaseBackupRetentionDays: 7,
	databaseLastBackupAt: "",
	purchasingMonthlyBudget: 0,
	cashierOwnInvoicesOnly: true,
	refundPinConfirmationEnabled: true,
	electronicWalletWithdrawalPolicy: "NET_AMOUNT",
	reportThresholdCashDifferenceRiskAmount: 100,
	reportThresholdExpenseRatioWatchPercent: 45,
	reportThresholdExpenseRatioRiskPercent: 60,
	reportThresholdLowStockRiskCount: 10,
	reportThresholdDeadStockRiskCount: 5,
	reportThresholdRepairBacklogInProgressCount: 5,
	reportThresholdDataQualityWatchScore: 85,
	reportThresholdDataQualityRiskScore: 70,
	reportTargetRepairCompletionRatePercent: 75,
	reportTargetNetCashFlowAmount: 0,
	reportTargetRevenueAmount: 0,
	reportTargetTransactionsCount: 0,
	reportTargetNetProfitAmount: 0,
	dashboardCashCriticalAmount: 0,
	dashboardCashWarningAmount: 1000,
	dashboardOutstandingRepairCriticalAmount: 25000,
	dashboardOutstandingRepairWarningAmount: 10000,
	dashboardLowStockCountCritical: 10,
	dashboardLowStockCountWarning: 5,
	dashboardLowStockValueCriticalAmount: 20000,
	dashboardLowStockValueWarningAmount: 10000,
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

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

const toEnum = (value, allowed, fallback) =>
	allowed.includes(value) ? value : fallback;

export const getAppConfig = () => ({
	...DEFAULT_APP_CONFIG,
	...appConfigStore.store,
});

export const updateAppConfig = (payload = {}) => {
	const current = getAppConfig();
	const nextExpenseRatioWatchPercent = clamp(
		asNumber(
			payload.reportThresholdExpenseRatioWatchPercent,
			current.reportThresholdExpenseRatioWatchPercent,
		),
		0,
		100,
	);
	const nextExpenseRatioRiskPercent = clamp(
		asNumber(
			payload.reportThresholdExpenseRatioRiskPercent,
			current.reportThresholdExpenseRatioRiskPercent,
		),
		nextExpenseRatioWatchPercent,
		100,
	);
	const nextDataQualityWatchScore = clamp(
		asNumber(
			payload.reportThresholdDataQualityWatchScore,
			current.reportThresholdDataQualityWatchScore,
		),
		0,
		100,
	);
	const nextDataQualityRiskScore = clamp(
		asNumber(
			payload.reportThresholdDataQualityRiskScore,
			current.reportThresholdDataQualityRiskScore,
		),
		0,
		nextDataQualityWatchScore,
	);
	const nextDashboardCashCriticalAmount = asNumber(
		payload.dashboardCashCriticalAmount,
		current.dashboardCashCriticalAmount,
	);
	const nextDashboardCashWarningAmount = Math.max(
		nextDashboardCashCriticalAmount,
		asNumber(payload.dashboardCashWarningAmount, current.dashboardCashWarningAmount),
	);
	const nextDashboardOutstandingRepairCriticalAmount = Math.max(
		0,
		asNumber(
			payload.dashboardOutstandingRepairCriticalAmount,
			current.dashboardOutstandingRepairCriticalAmount,
		),
	);
	const nextDashboardOutstandingRepairWarningAmount = clamp(
		asNumber(
			payload.dashboardOutstandingRepairWarningAmount,
			current.dashboardOutstandingRepairWarningAmount,
		),
		0,
		nextDashboardOutstandingRepairCriticalAmount,
	);
	const nextDashboardLowStockCountCritical = Math.max(
		0,
		Math.round(
			asNumber(
				payload.dashboardLowStockCountCritical,
				current.dashboardLowStockCountCritical,
			),
		),
	);
	const nextDashboardLowStockCountWarning = clamp(
		Math.round(
			asNumber(
				payload.dashboardLowStockCountWarning,
				current.dashboardLowStockCountWarning,
			),
		),
		0,
		nextDashboardLowStockCountCritical,
	);
	const nextDashboardLowStockValueCriticalAmount = Math.max(
		0,
		asNumber(
			payload.dashboardLowStockValueCriticalAmount,
			current.dashboardLowStockValueCriticalAmount,
		),
	);
	const nextDashboardLowStockValueWarningAmount = clamp(
		asNumber(
			payload.dashboardLowStockValueWarningAmount,
			current.dashboardLowStockValueWarningAmount,
		),
		0,
		nextDashboardLowStockValueCriticalAmount,
	);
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
		preferredPrinterName:
			payload.preferredPrinterName === undefined
				? current.preferredPrinterName
				: asTrimmed(payload.preferredPrinterName),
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
		sessionAutoLockEnabled:
			payload.sessionAutoLockEnabled === undefined
				? current.sessionAutoLockEnabled
				: Boolean(payload.sessionAutoLockEnabled),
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
		databaseBackupFolderPath:
			payload.databaseBackupFolderPath === undefined
				? current.databaseBackupFolderPath
				: asTrimmed(payload.databaseBackupFolderPath),
		databaseAutoBackupOnClose:
			payload.databaseAutoBackupOnClose === undefined
				? current.databaseAutoBackupOnClose
				: Boolean(payload.databaseAutoBackupOnClose),
		databaseBackupReminderEnabled:
			payload.databaseBackupReminderEnabled === undefined
				? current.databaseBackupReminderEnabled
				: Boolean(payload.databaseBackupReminderEnabled),
		databaseBackupReminderDays: Math.max(
			1,
			Math.round(
				asNumber(
					payload.databaseBackupReminderDays,
					current.databaseBackupReminderDays,
				),
			),
		),
		databaseBackupRetentionDays:
			payload.databaseBackupRetentionDays === "KEEP_FOREVER" ||
			payload.databaseBackupRetentionDays === 0
				? 0
				: [7, 14, 30].includes(
							Math.round(
								asNumber(
									payload.databaseBackupRetentionDays,
									current.databaseBackupRetentionDays,
								),
							),
						)
					? Math.round(
							asNumber(
								payload.databaseBackupRetentionDays,
								current.databaseBackupRetentionDays,
							),
						)
					: current.databaseBackupRetentionDays,
		databaseLastBackupAt:
			payload.databaseLastBackupAt === undefined
				? current.databaseLastBackupAt
				: asTrimmed(payload.databaseLastBackupAt),
		purchasingMonthlyBudget: Math.max(
			0,
			asNumber(payload.purchasingMonthlyBudget, current.purchasingMonthlyBudget),
		),
		cashierOwnInvoicesOnly:
			payload.cashierOwnInvoicesOnly === undefined
				? current.cashierOwnInvoicesOnly
				: Boolean(payload.cashierOwnInvoicesOnly),
		refundPinConfirmationEnabled:
			payload.refundPinConfirmationEnabled === undefined
				? current.refundPinConfirmationEnabled
				: Boolean(payload.refundPinConfirmationEnabled),
		electronicWalletWithdrawalPolicy: toEnum(
			payload.electronicWalletWithdrawalPolicy,
			["NET_AMOUNT", "FULL_AMOUNT_PLUS_FEE"],
			current.electronicWalletWithdrawalPolicy,
		),
		reportThresholdCashDifferenceRiskAmount: Math.max(
			0,
			asNumber(
				payload.reportThresholdCashDifferenceRiskAmount,
				current.reportThresholdCashDifferenceRiskAmount,
			),
		),
		reportThresholdExpenseRatioWatchPercent: nextExpenseRatioWatchPercent,
		reportThresholdExpenseRatioRiskPercent: nextExpenseRatioRiskPercent,
		reportThresholdLowStockRiskCount: Math.max(
			0,
			Math.round(
				asNumber(
					payload.reportThresholdLowStockRiskCount,
					current.reportThresholdLowStockRiskCount,
				),
			),
		),
		reportThresholdDeadStockRiskCount: Math.max(
			0,
			Math.round(
				asNumber(
					payload.reportThresholdDeadStockRiskCount,
					current.reportThresholdDeadStockRiskCount,
				),
			),
		),
		reportThresholdRepairBacklogInProgressCount: Math.max(
			0,
			Math.round(
				asNumber(
					payload.reportThresholdRepairBacklogInProgressCount,
					current.reportThresholdRepairBacklogInProgressCount,
				),
			),
		),
		reportThresholdDataQualityWatchScore: nextDataQualityWatchScore,
		reportThresholdDataQualityRiskScore: nextDataQualityRiskScore,
		reportTargetRepairCompletionRatePercent: clamp(
			asNumber(
				payload.reportTargetRepairCompletionRatePercent,
				current.reportTargetRepairCompletionRatePercent,
			),
			0,
			100,
		),
		reportTargetNetCashFlowAmount: asNumber(
			payload.reportTargetNetCashFlowAmount,
			current.reportTargetNetCashFlowAmount,
		),
		reportTargetRevenueAmount: Math.max(
			0,
			asNumber(payload.reportTargetRevenueAmount, current.reportTargetRevenueAmount),
		),
		reportTargetTransactionsCount: Math.max(
			0,
			Math.round(
				asNumber(
					payload.reportTargetTransactionsCount,
					current.reportTargetTransactionsCount,
				),
			),
		),
		reportTargetNetProfitAmount: asNumber(
			payload.reportTargetNetProfitAmount,
			current.reportTargetNetProfitAmount,
		),
		dashboardCashCriticalAmount: nextDashboardCashCriticalAmount,
		dashboardCashWarningAmount: nextDashboardCashWarningAmount,
		dashboardOutstandingRepairCriticalAmount:
			nextDashboardOutstandingRepairCriticalAmount,
		dashboardOutstandingRepairWarningAmount:
			nextDashboardOutstandingRepairWarningAmount,
		dashboardLowStockCountCritical: nextDashboardLowStockCountCritical,
		dashboardLowStockCountWarning: nextDashboardLowStockCountWarning,
		dashboardLowStockValueCriticalAmount: nextDashboardLowStockValueCriticalAmount,
		dashboardLowStockValueWarningAmount: nextDashboardLowStockValueWarningAmount,
	};

	appConfigStore.set(next);
	return getAppConfig();
};
