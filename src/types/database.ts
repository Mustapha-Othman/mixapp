export type Numeric = number | string;

export type RepairStatus =
	| "RECEIVED"
	| "DIAGNOSING"
	| "WAITING_PARTS"
	| "IN_REPAIR"
	| "READY"
	| "DELIVERED"
	| "CANCELLED";

export type RepairPriority = "NORMAL" | "URGENT";

export type InventoryCategory = string;

export type InventoryType = "FOR_SALE" | "INTERNAL_USE" | "BOTH";

export type PaymentMethod = "CASH" | "CARD" | "TRANSFER" | "MOBILE" | "OTHER";
export type SaleStatus = "COMPLETED" | "VOIDED";

export type InvoiceStatus = "DRAFT" | "SENT" | "PAID" | "PARTIAL" | "VOID";

export type ExpenseCategory = string;

export type StockAdjustmentReason =
	| "RECEIVED_SHIPMENT"
	| "DAMAGED"
	| "USED_IN_REPAIR"
	| "SALE"
	| "RETURN"
	| "MANUAL_CORRECTION";

export type UserRole = "ADMIN" | "CASHIER" | "TECHNICIAN";
export type DebtType = "OWE" | "OWED_TO_ME";
export type DebtStatus = "OPEN" | "PARTIAL" | "PAID" | "CANCELLED";
export type DataChangeDomain =
	| "customers"
	| "repairs"
	| "sales"
	| "invoices"
	| "refunds"
	| "expenses"
	| "suppliers"
	| "purchaseOrders"
	| "inventory"
	| "debts"
	| "dashboard"
	| "reports";

export type DataChangeEvent = {
	channel: string;
	domains: DataChangeDomain[];
	changedAt: string;
};

export type AuthUser = {
	id: number;
	username: string;
	displayName: string | null;
	role: UserRole;
	isActive: boolean;
	lastLoginAt: string | null;
	createdAt: string;
	updatedAt: string;
};

export type AuthSession = {
	authenticated: boolean;
	user: AuthUser | null;
};

export type LicenseState =
	| "ACTIVE"
	| "GRACE"
	| "EXPIRED"
	| "INVALID"
	| "UNLICENSED"
	| "UNCONFIGURED";

export type LicenseSummary = {
	licenseId: string;
	customerName: string;
	customerEmail: string | null;
	issuedAt: string;
	notBefore: string;
	expiresAt: string;
	gracePeriodDays: number;
	allowedOfflineDays: number;
	maxDevices: number;
	features: string[];
	deviceFingerprintHash: string;
};

export type LicenseStatus = {
	state: LicenseState;
	appUsable: boolean;
	machineHash: string;
	machineLabel: string;
	enabledFeatures: string[];
	license: LicenseSummary | null;
	reasonKey: string;
	daysRemaining: number | null;
	graceEndsAt: string | null;
	offlineCheckInDueAt?: string | null;
	checkedAt: string;
	activationEndpoint: string;
	isTimeSynced?: boolean;
	fingerprintMatch?: {
		score: number;
		threshold: number;
		matchedKeys: string[];
		missingKeys: string[];
	} | null;
};

export type OfflineActivationChallenge = {
	type: "UNOLITESYSTEM_OFFLINE_CHALLENGE";
	version: number;
	challengeId: string;
	issuedAt: string;
	activationCode?: string;
	app: {
		name: string;
		version: string;
	};
	machine: {
		fingerprintHash: string;
		fingerprint: {
			schema: string;
			threshold: number;
			hash?: string;
			components: Record<
				string,
				{
					hash: string;
					weight: number;
					stable: boolean;
				}
			>;
		};
		label: string;
		platform: string;
		arch: string;
		hostname: string;
	};
};

export type ApiListResult<T> = {
	rows: T[];
	total: number;
	page: number;
	pageSize: number;
	totalPages: number;
};

export type Customer = {
	id: number;
	name: string;
	phone: string;
	whatsappOptIn: boolean;
	whatsappNumber: string | null;
	email: string | null;
	address: string | null;
	createdAt: string;
	updatedAt: string;
	totalRepairs?: number;
	totalInvoices?: number;
	totalSpent?: number;
	outstandingDebit?: number;
	lastVisit?: string | null;
	loyaltyPoints?: number;
	repairs?: RepairJob[];
	sales?: Sale[];
};

export type SalePayment = {
	id: number;
	saleId: number;
	method: PaymentMethod;
	amount: Numeric;
	reference: string | null;
	createdAt: string;
};

export type Technician = {
	id: number;
	name: string;
	phone: string;
	specialty: string;
	createdAt: string;
	updatedAt: string;
};

export type Supplier = {
	id: number;
	name: string;
	contactPerson: string;
	phone: string;
	email: string | null;
	address: string | null;
	createdAt: string;
	updatedAt: string;
};

export type InventoryItem = {
	id: number;
	name: string;
	sku: string;
	barcode: string | null;
	imagePath: string | null;
	category: InventoryCategory;
	categories?: InventoryCategory[];
	type: InventoryType;
	brand: string | null;
	model: string | null;
	costPrice: Numeric;
	sellPrice: Numeric;
	quantity: number;
	minQuantity: number;
	supplierId: number | null;
	createdAt: string;
	updatedAt: string;
	lastPriceChangedAt?: string | null;
	lastPriceChangedByName?: string | null;
	lastPriceChangedByRole?: string | null;
	stockStatus?: "OK" | "LOW" | "OUT";
	supplier?: Supplier | null;
};

export type InventoryCategoryOption = {
	id: number;
	name: string;
	nameKey: string;
	itemCount: number;
	createdAt: string;
	updatedAt: string;
};

export type ExpenseCategoryOption = {
	id: number;
	name: string;
	nameKey: string;
	expenseCount: number;
	createdAt: string;
	updatedAt: string;
};

export type RepairStatusHistory = {
	id: number;
	repairJobId: number;
	fromStatus: RepairStatus | null;
	toStatus: RepairStatus;
	note: string | null;
	changedAt: string;
};

export type RepairPhoto = {
	id: number;
	repairJobId: number;
	filePath: string;
	caption: string | null;
	createdAt: string;
};

export type CancelledResult = {
	cancelled: true;
};

export type RepairJobPart = {
	id: number;
	repairJobId: number;
	inventoryItemId: number | null;
	partName: string | null;
	quantity: number;
	unitCost: Numeric;
	createdAt: string;
	inventoryItem?: InventoryItem | null;
};

export type RepairJobService = {
	id: number;
	repairJobId: number;
	serviceCatalogId: number | null;
	name: string;
	quantity: number;
	unitPrice: Numeric;
	internalCost: Numeric;
	notes: string | null;
	technicianId: number | null;
	technician?: Pick<Technician, "id" | "name"> | null;
	createdAt: string;
	updatedAt: string;
};

export type RepairServiceCatalogItem = {
	id: number;
	name: string;
	defaultPrice: Numeric;
	defaultInternalCost: Numeric;
	description: string | null;
	isActive: boolean;
	sortOrder: number;
	createdAt: string;
	updatedAt: string;
};

export type RepairJob = {
	id: number;
	ticketNumber: string;
	customerId: number;
	deviceBrand: string;
	deviceModel: string;
	deviceColor: string;
	serialNumber: string | null;
	passwordPin: string | null;
	hasPasswordPin: boolean;
	issueDescription: string;
	diagnosis: string | null;
	status: RepairStatus;
	priority: RepairPriority;
	estimatedCost: Numeric;
	finalCost: Numeric | null;
	deposit: Numeric;
	laborCost: Numeric;
	assignedTechnicianId: number | null;
	receivedAt: string;
	estimatedCompletionDate: string | null;
	completedAt: string | null;
	deliveredAt: string | null;
	internalNotes: string | null;
	createdAt: string;
	updatedAt: string;
	customer?: Customer;
	assignedTechnician?: Technician | null;
	parts?: RepairJobPart[];
	services?: RepairJobService[];
	photos?: RepairPhoto[];
	statusHistory?: RepairStatusHistory[];
	invoice?: Invoice | null;
	partsCost?: number;
	servicesTotal?: number;
	servicesCost?: number;
	totalCost?: number;
};

export type SaleItem = {
	id: number;
	saleId: number;
	inventoryItemId: number;
	quantity: number;
	unitPrice: Numeric;
	unitCost?: Numeric;
	subtotal: Numeric;
	createdAt: string;
	inventoryItem?: InventoryItem;
};

export type SaleReturnItem = {
	id: number;
	returnId: number;
	saleItemId: number;
	quantity: number;
	condition: "RESALABLE" | "DAMAGED" | "DEFECTIVE";
};

export type SaleReturn = {
	id: number;
	saleId: number;
	amountRefunded: Numeric;
	reason: string | null;
	createdAt: string;
	items?: SaleReturnItem[];
};

export type Sale = {
	id: number;
	saleNumber: string;
	customerId: number | null;
	status: SaleStatus;
	totalAmount: Numeric;
	discountAmount: Numeric;
	finalAmount: Numeric;
	paymentMethod: PaymentMethod;
	paidAt: string;
	notes: string | null;
	createdAt: string;
	updatedAt: string;
	customer?: Customer | null;
	items?: SaleItem[];
	payments?: SalePayment[];
	changeDue?: Numeric;
	loyaltyEarnedPoints?: number;
	loyaltyRedeemedPoints?: number;
	invoice?: Invoice | null;
	returns?: SaleReturn[];
};

export type ParkedSale = {
	id: number;
	reference: string;
	customerId: number | null;
	customerName: string | null;
	customerPhone: string | null;
	cart: Array<{
		inventoryItemId: number;
		name: string;
		sku: string;
		imagePath: string | null;
		quantity: number;
		unitPrice: number;
		available: number;
	}>;
	paymentDraft: Record<string, unknown> | null;
	discountMode: "fixed" | "percent";
	discountValue: Numeric;
	discountAmount: Numeric;
	notes: string | null;
	createdByUserId: number | null;
	createdByUsername: string | null;
	createdAt: string;
	updatedAt: string;
};

export type PurchaseOrder = {
	id: number;
	poNumber: string;
	supplierId: number;
	supplierName: string | null;
	status: "PENDING" | "RECEIVED" | "CANCELLED";
	amountPaid: number;
	paymentStatus: "UNPAID" | "PARTIAL" | "PAID";
	notes: string | null;
	expectedDate: string | null;
	receivedAt: string | null;
	createdAt: string;
	updatedAt: string;
	items: Array<{
		id: number;
		purchaseOrderId: number;
		inventoryItemId: number;
		quantity: number;
		unitCost: Numeric;
		sellPrice?: Numeric | null;
		priceChangeReason?: string | null;
		priceChangeType?: string | null;
		itemName: string;
		itemSku: string;
	}>;
};

export type AppConfig = {
	shopName?: string;
	currencyCode: string;
	currencySymbol: string;
	scannerMode: "HID" | "WEBCAM";
	printerMode: "STANDARD" | "THERMAL";
	preferredPrinterName: string;
	thermalPaperSize: "58mm" | "80mm";
	taxEnabled: boolean;
	taxName: string;
	taxRate: Numeric;
	discountAlertThresholdPercent: Numeric;
	lowStockDefaultThreshold: number;
	sessionAutoLockEnabled: boolean;
	sessionLockMinutes: number;
	receiptHeader: string;
	receiptFooter: string;
	receiptShowCashier: boolean;
	receiptShowCustomer: boolean;
	reportSchedulerEnabled: boolean;
	reportSchedulerDaily: boolean;
	reportSchedulerMonthly: boolean;
	reportSchedulerPath: string;
	databaseBackupFolderPath: string;
	databaseAutoBackupOnClose: boolean;
	databaseBackupReminderEnabled: boolean;
	databaseBackupReminderDays: Numeric;
	databaseBackupRetentionDays: Numeric;
	databaseLastBackupAt: string;
	purchasingMonthlyBudget: Numeric;
	cashierOwnInvoicesOnly: boolean;
	refundPinConfirmationEnabled: boolean;
	electronicWalletWithdrawalPolicy: "NET_AMOUNT" | "FULL_AMOUNT_PLUS_FEE";
	reportThresholdCashDifferenceRiskAmount: Numeric;
	reportThresholdExpenseRatioWatchPercent: Numeric;
	reportThresholdExpenseRatioRiskPercent: Numeric;
	reportThresholdLowStockRiskCount: Numeric;
	reportThresholdDeadStockRiskCount: Numeric;
	reportThresholdRepairBacklogInProgressCount: Numeric;
	reportThresholdDataQualityWatchScore: Numeric;
	reportThresholdDataQualityRiskScore: Numeric;
	reportTargetRepairCompletionRatePercent: Numeric;
	reportTargetNetCashFlowAmount: Numeric;
	reportTargetRevenueAmount: Numeric;
	reportTargetTransactionsCount: Numeric;
	reportTargetNetProfitAmount: Numeric;
	dashboardCashCriticalAmount: Numeric;
	dashboardCashWarningAmount: Numeric;
	dashboardOutstandingRepairCriticalAmount: Numeric;
	dashboardOutstandingRepairWarningAmount: Numeric;
	dashboardLowStockCountCritical: Numeric;
	dashboardLowStockCountWarning: Numeric;
	dashboardLowStockValueCriticalAmount: Numeric;
	dashboardLowStockValueWarningAmount: Numeric;
};

export type ElectronicServiceProvider = {
	id: number;
	name: string;
	type: "machine" | "wallet" | "provider" | "other" | string;
	currentBalance: Numeric;
	openingBalance: Numeric;
	creditLimit: Numeric;
	payableBalance: Numeric;
	allowNegativeBalance: boolean;
	isActive: boolean;
	notes: string | null;
	createdAt: string;
	updatedAt: string;
};

export type ElectronicServiceCatalogItem = {
	id: number;
	providerId: number;
	providerName?: string | null;
	name: string;
	category: string;
	operationType: string;
	feeType: "fixed" | "percent" | "tiered" | "manual" | string;
	feeValue: Numeric;
	tiers?: Array<Record<string, unknown>>;
	tiersJson?: string | null;
	affectsProviderBalance: boolean;
	providerBalanceDirection: "decrease" | "increase" | "none" | string;
	cashDirection: "increase" | "decrease" | "none" | string;
	isActive: boolean;
	sortOrder: number;
	notes: string | null;
	createdAt: string;
	updatedAt: string;
};

export type ElectronicServiceTransaction = {
	id: number;
	providerId: number;
	providerName?: string | null;
	serviceId: number;
	serviceName?: string | null;
	serviceCategory?: string | null;
	operationType?: string | null;
	amount: Numeric;
	serviceFee: Numeric;
	totalCollected: Numeric;
	providerBalanceBefore: Numeric;
	providerBalanceAfter: Numeric;
	cashAmount: Numeric;
	profitAmount: Numeric;
	customerPhone: string | null;
	customerName: string | null;
	referenceNumber: string | null;
	paymentMethod: string;
	status: "completed" | "failed" | "cancelled" | "reversed" | string;
	employeeId: number | null;
	employeeName: string | null;
	reversedTransactionId: number | null;
	cancelledAt: string | null;
	cancelledByUserId: number | null;
	cancellationReason: string | null;
	notes: string | null;
	createdAt: string;
	updatedAt: string;
};

export type ElectronicProviderSettlement = {
	id: number;
	providerId: number;
	providerName?: string | null;
	type: string;
	amount: Numeric;
	cashImpact: Numeric;
	debtImpact: Numeric;
	balanceBefore: Numeric;
	balanceAfter: Numeric;
	referenceNumber: string | null;
	notes: string | null;
	employeeId: number | null;
	employeeName: string | null;
	createdAt: string;
};

export type SystemPrinter = {
	name: string;
	displayName: string;
	description: string;
	isDefault: boolean;
	status: number;
};

export type AuditLogEntry = {
	id: number;
	timestamp: string;
	userId: number;
	userName: string;
	userRole: string;
	action: string;
	module: string;
	entityType: string | null;
	entityId: number | null;
	entityLabel: string | null;
	oldValue: unknown | null;
	newValue: unknown | null;
	oldValueText: string | null;
	newValueText: string | null;
	details: string | null;
	ipAddress: string | null;
	sessionId: string | null;
	prevHash: string | null;
	entryHash: string | null;
	isSuspicious: boolean;
};

export type AuditLogSummary = {
	totalActionsToday: number;
	totalActionsWeek: number;
	mostActiveUserToday: {
		userId: number;
		userName: string;
		totalActions: number;
	} | null;
	lastLoginPerUser: Array<{
		userId: number;
		userName: string;
		lastLoginAt: string | null;
	}>;
};

export type CashierActivityRow = {
	userId: number;
	username: string;
	displayName: string | null;
	role: UserRole;
	salesToday: number;
	salesWeek: number;
	salesMonth: number;
	revenueHandled: Numeric;
	discountCount: number;
	discountAmount: Numeric;
	refundCount: number;
	repairJobsCreated: number;
	repairJobsCompleted: number;
	loginLogoutTimes: Array<{
		action: string;
		timestamp: string;
	}>;
	suspiciousActions: Array<{
		action: string;
		timestamp: string;
		details: string | null;
	}>;
};

export type Invoice = {
	id: number;
	invoiceNumber: string;
	customerId: number;
	repairJobId: number | null;
	saleId: number | null;
	subtotal: Numeric;
	taxRate: Numeric;
	taxAmount: Numeric;
	discountAmount: Numeric;
	total: Numeric;
	amountPaid: Numeric;
	amountDue: Numeric;
	status: InvoiceStatus;
	cashierName: string | null;
	dueDate: string | null;
	paidAt: string | null;
	notes: string | null;
	createdAt: string;
	updatedAt: string;
	customer?: Customer;
	repairJob?: RepairJob | null;
	sale?: Sale | null;
};

export type RefundSourceType = "SALE" | "REPAIR";

export type RefundRecord = {
	id: number;
	refundNumber: string;
	sourceType: RefundSourceType;
	saleId: number | null;
	repairJobId: number | null;
	invoiceId: number | null;
	customerId: number | null;
	amount: Numeric;
	reason: string | null;
	paymentMethod: string | null;
	oldAmountPaid: Numeric | null;
	newAmountPaid: Numeric | null;
	oldAmountDue: Numeric | null;
	newAmountDue: Numeric | null;
	oldStatus: string | null;
	newStatus: string | null;
	refundedByUserId: number | null;
	refundedByName: string | null;
	refundedByRole: string | null;
	metadata: Record<string, unknown> | null;
	customerName: string | null;
	customerPhone: string | null;
	invoiceNumber: string | null;
	saleNumber: string | null;
	ticketNumber: string | null;
	createdAt: string;
};

export type RefundListResult = ApiListResult<RefundRecord> & {
	summary: {
		totalCount: number;
		totalAmount: number;
		saleAmount: number;
		repairAmount: number;
	};
};

export type Expense = {
	id: number;
	description: string;
	amount: Numeric;
	category: ExpenseCategory;
	paidAt: string;
	notes: string | null;
	receiptPath: string | null;
	createdAt: string;
	updatedAt: string;
};

export type ExpenseCategorySummary = {
	category: ExpenseCategory;
	total: number;
	count: number;
	percent: number;
};

export type ExpenseSummary = {
	totalAmount: number;
	totalCount: number;
	averageAmount: number;
	topCategory: ExpenseCategorySummary | null;
	categories: ExpenseCategorySummary[];
};

export type ExpenseListResult = ApiListResult<Expense> & {
	summary?: ExpenseSummary;
};

export type DebtPayment = {
	id: number;
	debtId: number;
	paymentAmount: Numeric;
	paymentDate: string;
	notes: string | null;
	createdAt: string;
};

export type Debt = {
	id: number;
	title: string;
	personName: string;
	debtType: DebtType;
	totalAmount: Numeric;
	remainingAmount: Numeric;
	paidAmount?: Numeric;
	createdAt: string;
	dueDate: string;
	status: DebtStatus;
	notes: string | null;
	cancelledAt: string | null;
	paidAt: string | null;
	updatedAt: string;
	isLinkedInvoiceDebt?: boolean;
	linkedInvoiceId?: number | null;
	linkedSaleId?: number | null;
	linkedCustomerId?: number | null;
	payments?: DebtPayment[];
};

export type DebtListResult = ApiListResult<Debt> & {
	summary: {
		totalRemaining: number;
		totalOwedToMeRemaining: number;
		totalOweRemaining: number;
		totalPaidAmount?: number;
		owedToMeCount: number;
		oweCount: number;
		paidCount?: number;
		paidTotal?: number;
		cancelledCount?: number;
		upcomingRemaining: number;
		overdueRemaining: number;
		upcomingCount: number;
		overdueCount: number;
		upcomingDays: number;
	};
};

export type StockAdjustment = {
	id: number;
	inventoryItemId: number;
	delta: number;
	reason: StockAdjustmentReason;
	note: string | null;
	relatedRepairJobId: number | null;
	relatedSaleId: number | null;
	createdAt: string;
	inventoryItem?: InventoryItem;
};

export type InventoryPriceHistoryEntry = {
	id: number;
	timestamp: string;
	changedByName: string;
	changedByRole: string;
	entryType: "INITIAL" | "UPDATED";
	oldCostPrice: number | null;
	newCostPrice: number | null;
	oldSellPrice: number | null;
	newSellPrice: number | null;
	reason: string | null;
	details: string | null;
};

export type DashboardOverview = {
	reportType?: string;
	period?: {
		startDate: string;
		endDate: string;
	};
	statusTrend7Days?: Array<{
		day: string;
		cashPosition: number;
		outstandingRepairValue: number;
		lowStockCount: number;
		lowStockValueAtRisk: number;
	}>;
	topRow: {
		todayRevenue: number;
		todayRevenueVsYesterday: {
			amount: number;
			percent: number;
		};
		todayProfit: number;
		todayProfitMarginPercent: number;
		todayTransactions: number;
		averageTransactionValue: number;
		activeRepairs: number;
		readyRepairsToday: number;
	};
	middleRow: {
		revenueThisMonthVsLastMonth: Array<{
			day: number;
			thisMonth: number;
			lastMonth: number;
		}>;
		expensesThisMonthVsLastMonth: Array<{
			day: number;
			thisMonth: number;
			lastMonth: number;
		}>;
		topSellingProductsThisWeek: Array<{
			productName: string;
			sku: string;
			unitsSold: number;
			revenue: number;
		}>;
	};
	bottomRow: {
		cashPositionNow: number;
		outstandingRepairValue: number;
		lowStockAlerts: {
			count: number;
			valueAtRisk: number;
		};
		recentTransactions: Array<{
			saleId: number;
			saleNumber: string;
			paidAt: string;
			customerName: string;
			cashierName: string;
			amount: number;
		}>;
	};
	kpis?: {
		todayRevenue: number;
		openRepairs: number;
		readyForPickup: number;
		lowStockItems: number;
	};
	repairPipeline?: Array<{ status: RepairStatus; count: number }>;
	recentActivity?: Array<{
		type: "repair" | "sale";
		timestamp: string;
		title: string;
		subtitle: string;
	}>;
	revenueChart?: Array<{ date: string; income: number; expenses: number }>;
	topSellingItems?: Array<{
		id: number;
		name: string;
		quantity: number;
		revenue: number;
	}>;
	totalInventoryValueCost?: number;
	totalInventoryValueRetail?: number;
};

export type AppSettings = {
	id: number;
	shopName: string | null;
	address: string | null;
	phone: string | null;
	email: string | null;
	logoPath: string | null;
	defaultTaxRate: Numeric;
	invoicePrefix: string;
	invoiceNotesTemplate: string | null;
	whatsappEnabled: boolean;
	whatsappAutoSendStatusUpdates: boolean;
	whatsappSendOnlyOptedIn: boolean;
	whatsappDefaultCountryCode: string | null;
	whatsappPhoneNumberId: string | null;
	whatsappAccessToken: string | null;
	whatsappStatusTemplate: string | null;
	firstLaunchCompleted: boolean;
	createdAt: string;
	updatedAt: string;
};

export type WhatsAppSendResult = {
	ok: boolean;
	skipped?: boolean;
	reason?: string | null;
	customerId?: number | null;
	phoneRaw?: string | null;
	phoneE164?: string | null;
	providerMessageId?: string | null;
};

export type WhatsAppBroadcastResult = {
	total: number;
	sent: number;
	failed: number;
	skipped: number;
	results: Array<{
		customerId: number;
		status: "sent" | "failed" | "skipped";
		reason: string | null;
		phoneE164: string | null;
	}>;
};

export type WhatsAppDiagnostics = {
	settings: {
		enabled: boolean;
		autoSendStatusUpdates: boolean;
		sendOnlyOptedIn: boolean;
		defaultCountryCode: string | null;
		phoneNumberId: string | null;
		hasAccessToken: boolean;
		statusTemplate: string | null;
	};
	summary: {
		total: number;
		sent: number;
		failed: number;
		skipped: number;
		lastAttemptAt: string | null;
	};
	recent: Array<{
		id: number;
		customerId: number | null;
		repairJobId: number | null;
		messageType: string;
		status: string;
		phoneRaw: string | null;
		phoneE164: string | null;
		errorMessage: string | null;
		messageBody: string;
		attemptedAt: string;
		customer?: {
			id: number;
			name: string;
			phone: string;
		} | null;
		repairJob?: {
			id: number;
			ticketNumber: string;
			status: string;
		} | null;
	}>;
	recommendations: string[];
};

export type BootstrapPayload = {
	settings: AppSettings;
	dashboard: DashboardOverview;
	lowStockCount: number;
	setupRequired: boolean;
	enums: {
		repairStatus: RepairStatus[];
		repairPriority: RepairPriority[];
		inventoryCategory: InventoryCategory[];
		inventoryType: InventoryType[];
		paymentMethod: PaymentMethod[];
		saleStatus: SaleStatus[];
		invoiceStatus: InvoiceStatus[];
		expenseCategory: ExpenseCategory[];
		stockAdjustmentReason: StockAdjustmentReason[];
		debtType: DebtType[];
		debtStatus: DebtStatus[];
		userRole: UserRole[];
	};
};

export type DateRange = {
	from?: string;
	to?: string;
};

export type Filters = Record<string, unknown>;

export type ReportRequestPayload = {
	startDate?: string;
	endDate?: string;
	from?: string;
	to?: string;
	dateRange?: DateRange;
	filters?: Filters;
};

export type UnoLiteSystemApi = {
	bootstrap: () => Promise<BootstrapPayload>;
	license: {
		getStatus: () => Promise<LicenseStatus>;
		activateOnline: (payload: {
			activationCode: string;
			endpoint?: string;
			timeoutMs?: number;
		}) => Promise<LicenseStatus>;
		generateChallenge: (activationCode?: string) => Promise<{
			challenge: OfflineActivationChallenge;
			challengeText: string;
			suggestedFileName: string;
		}>;
		saveChallenge: (activationCode?: string) => Promise<
			| { cancelled: true }
			| {
					cancelled: false;
					path: string;
					challenge: OfflineActivationChallenge;
					challengeText: string;
					suggestedFileName: string;
			  }
		>;
		importLicense: (filePath?: string) => Promise<
			| { cancelled: true }
			| {
					cancelled: false;
					path: string;
					status: LicenseStatus;
			  }
		>;
	};
	auth: {
		status: () => Promise<AuthSession>;
		login: (username: string, password: string) => Promise<AuthSession>;
		loginPin: (username: string, pin: string) => Promise<AuthSession>;
		logout: () => Promise<{ ok: boolean }>;
		changePassword: (
			currentPassword: string,
			nextPassword: string,
		) => Promise<{ ok: boolean; user: AuthUser | null }>;
		users: {
			getAll: () => Promise<AuthUser[]>;
			create: (data: {
				username: string;
				password?: string;
				pin?: string;
				displayName?: string;
				role?: UserRole;
				isActive?: boolean;
			}) => Promise<AuthUser>;
			update: (
				id: number,
				data: Partial<{
					username: string;
					password: string;
					pin: string;
					displayName: string;
					role: UserRole;
					isActive: boolean;
				}>,
			) => Promise<AuthUser>;
			delete: (id: number) => Promise<{ ok: boolean }>;
		};
	};
	dashboard: {
		getOverview: () => Promise<DashboardOverview>;
	};
	customers: {
		getAll: (filters?: Filters) => Promise<ApiListResult<Customer>>;
		getById: (id: number) => Promise<Customer>;
		create: (data: Partial<Customer>) => Promise<Customer>;
		update: (id: number, data: Partial<Customer>) => Promise<Customer>;
		delete: (id: number) => Promise<{ ok: boolean }>;
	};
	whatsapp: {
		sendCustomerMessage: (payload: {
			customerId: number;
			message: string;
			repairJobId?: number | null;
			force?: boolean;
		}) => Promise<WhatsAppSendResult>;
		sendBroadcast: (payload: {
			message: string;
			onlyOptedIn?: boolean;
			customerIds?: number[];
			delayMs?: number;
		}) => Promise<WhatsAppBroadcastResult>;
		getDiagnostics: (payload?: {
			limit?: number;
		}) => Promise<WhatsAppDiagnostics>;
	};
	repairs: {
		getAll: (filters?: Filters) => Promise<ApiListResult<RepairJob>>;
		getById: (id: number) => Promise<RepairJob>;
		create: (data: Record<string, unknown>) => Promise<RepairJob>;
		update: (id: number, data: Record<string, unknown>) => Promise<RepairJob>;
		delete: (id: number) => Promise<{ ok: boolean }>;
		updateStatus: (
			id: number,
			status: RepairStatus,
			note?: string | null,
		) => Promise<RepairJob>;
		addPart: (
			repairId: number,
			inventoryItemId: number | null,
			qty: number,
			unitCost?: Numeric | null,
			partName?: string | null,
		) => Promise<RepairJobPart>;
		deletePart: (repairPartId: number) => Promise<RepairJobPart>;
		addService: (
			repairId: number,
			data: Record<string, unknown>,
		) => Promise<RepairJobService>;
		updateService: (
			serviceId: number,
			data: Record<string, unknown>,
		) => Promise<RepairJobService>;
		deleteService: (serviceId: number) => Promise<RepairJobService>;
		listServiceCatalog: (
			filters?: Record<string, unknown>,
		) => Promise<RepairServiceCatalogItem[]>;
		createServiceCatalogItem: (
			data: Record<string, unknown>,
		) => Promise<RepairServiceCatalogItem>;
		updateServiceCatalogItem: (
			id: number,
			data: Record<string, unknown>,
		) => Promise<RepairServiceCatalogItem>;
		addPhoto: (
			payload: Record<string, unknown>,
		) => Promise<RepairPhoto | CancelledResult>;
		refund: (
			id: number,
			amount?: Numeric | null,
			reason?: string | null,
			pin?: string | null,
			options?: {
				fullReturn?: boolean;
				laborAmount?: Numeric | null;
				parts?: Array<{ id?: number; repairJobPartId?: number; quantity: number }>;
			},
		) => Promise<RepairJob>;
		revealPin: (
			id: number,
		) => Promise<{ id: number; passwordPin: string | null }>;
		generateTicketPdf: (
			id: number,
		) => Promise<{ cancelled: boolean; path?: string }>;
	};
	inventory: {
		pickImage: () => Promise<{ cancelled: boolean; path?: string }>;
		saveCapturedImage: (
			dataUrl: string,
		) => Promise<{ cancelled: boolean; path?: string }>;
		barcodePrinted: (payload: {
			inventoryItemId?: number | null;
			name?: string | null;
			sku?: string | null;
			barcode?: string | null;
		}) => Promise<{ ok: boolean }>;
		getAll: (filters?: Filters) => Promise<ApiListResult<InventoryItem>>;
		getPosProducts: (
			filters?: Filters,
		) => Promise<ApiListResult<InventoryItem>>;
		getStockCounts: (filters?: Filters) => Promise<{
			refill: number;
			out: number;
		}>;
		getByCode: (code: string) => Promise<InventoryItem | null>;
		categories: {
			getAll: () => Promise<InventoryCategoryOption[]>;
			create: (data: {
				name: string;
			}) => Promise<InventoryCategoryOption | null>;
			update: (
				id: number,
				data: {
					name: string;
				},
			) => Promise<InventoryCategoryOption | null>;
			delete: (id: number) => Promise<{ ok: boolean }>;
		};
		getById: (id: number) => Promise<InventoryItem>;
		create: (data: Record<string, unknown>) => Promise<InventoryItem>;
		update: (
			id: number,
			data: Record<string, unknown>,
		) => Promise<InventoryItem>;
		delete: (id: number) => Promise<{ ok: boolean }>;
		adjustStock: (
			id: number,
			adjustment: number,
			reason: StockAdjustmentReason,
			note?: string | null,
			metadata?: Record<string, unknown>,
		) => Promise<InventoryItem>;
		createAdjustment: (payload: Record<string, unknown>) => Promise<Record<string, unknown>>;
		createDamagedStock: (payload: Record<string, unknown>) => Promise<Record<string, unknown>>;
		getLowStock: () => Promise<InventoryItem[]>;
		getInventoryAdjustments: (
			filters?: Filters,
		) => Promise<ApiListResult<Record<string, unknown>>>;
		getDamagedStock: (
			filters?: Filters,
		) => Promise<ApiListResult<Record<string, unknown>>>;
		getAdjustments: (
			filters?: Filters,
		) => Promise<ApiListResult<StockAdjustment>>;
		getPriceHistory: (
			inventoryItemId: number,
			filters?: Filters,
		) => Promise<InventoryPriceHistoryEntry[]>;
		exportPriceHistoryCsv: (
			inventoryItemId: number,
			language?: "en" | "ar",
		) => Promise<
			{ cancelled: true } | { cancelled: false; path: string; rows: number }
		>;
		printPriceHistory: (
			inventoryItemId: number,
			language?: "en" | "ar",
		) => Promise<{ cancelled: boolean }>;
		importCsv: () => Promise<
			| { cancelled: true }
			| {
					cancelled: false;
					sourcePath: string;
					total: number;
					created: number;
					updated: number;
					skipped: number;
					errors: string[];
			  }
		>;
		exportCsv: () => Promise<
			{ cancelled: true } | { cancelled: false; path: string; rows: number }
		>;
	};
	sales: {
		getAll: (filters?: Filters) => Promise<ApiListResult<Sale>>;
		getById: (id: number) => Promise<Sale>;
		create: (cartData: Record<string, unknown>) => Promise<Sale>;
		park: (payload: Record<string, unknown>) => Promise<ParkedSale>;
		getParked: (filters?: Filters) => Promise<ApiListResult<ParkedSale>>;
		resumeParked: (id: number) => Promise<ParkedSale>;
		deleteParked: (id: number) => Promise<{ ok: boolean }>;
		getLoyalty: (
			customerId: number,
		) => Promise<{ customerId: number; points: number }>;
		void: (id: number, pin?: string | null) => Promise<Sale>;
		returnItems: (payload: {
			saleId: number;
			reason?: string | null;
			paymentMethod?: string | null;
			pin?: string | null;
			items: Array<{
				saleItemId: number;
				quantity: number;
				condition?: "RESALABLE" | "DAMAGED" | "DEFECTIVE";
			}>;
		}) => Promise<Record<string, unknown>>;
	};
	refunds: {
		getAll: (filters?: Filters) => Promise<RefundListResult>;
		getById: (id: number) => Promise<RefundRecord>;
		print: (id: number) => Promise<{ cancelled: boolean }>;
		generatePdf: (id: number) => Promise<{ cancelled: boolean; path?: string }>;
	};
	invoices: {
		getAll: (filters?: Filters) => Promise<ApiListResult<Invoice>>;
		getById: (id: number) => Promise<Invoice>;
		create: (data: Record<string, unknown>) => Promise<Invoice>;
		update: (id: number, data: Record<string, unknown>) => Promise<Invoice>;
		delete: (id: number) => Promise<{ ok: boolean }>;
		print: (
			id: number,
			language?: "en" | "ar",
		) => Promise<{ cancelled: boolean }>;
		generatePdf: (
			id: number,
			language?: "en" | "ar",
		) => Promise<{ cancelled: boolean; path?: string }>;
		updateStatus: (id: number, status: InvoiceStatus) => Promise<Invoice>;
	};
	expenses: {
		getAll: (filters?: Filters) => Promise<ExpenseListResult>;
		categories: {
			getAll: () => Promise<ExpenseCategoryOption[]>;
			create: (data: {
				name: string;
			}) => Promise<ExpenseCategoryOption | null>;
			update: (
				id: number,
				data: {
					name: string;
				},
			) => Promise<ExpenseCategoryOption | null>;
			delete: (id: number) => Promise<{ ok: boolean }>;
		};
		pickReceiptImage: () => Promise<{ cancelled: boolean; path?: string }>;
		create: (data: Record<string, unknown>) => Promise<Expense>;
		update: (id: number, data: Record<string, unknown>) => Promise<Expense>;
		delete: (id: number) => Promise<{ ok: boolean }>;
	};
	debts: {
		getAll: (
			filters?: Filters & {
				scope?: "ALL" | "ACTIVE" | "UPCOMING" | "OVERDUE";
				debtType?: DebtType;
				status?: DebtStatus;
				upcomingDays?: number;
				createdFrom?: string;
				createdTo?: string;
				dueFrom?: string;
				dueTo?: string;
				remainingOnly?: boolean;
			},
		) => Promise<DebtListResult>;
		getById: (id: number) => Promise<Debt>;
		create: (data: {
			title: string;
			description?: string;
			personName?: string;
			person_name?: string;
			debtType?: DebtType;
			debt_type?: DebtType;
			totalAmount?: Numeric;
			total_amount?: Numeric;
			createdAt?: string;
			created_at?: string;
			dueDate?: string;
			due_date?: string;
			notes?: string | null;
		}) => Promise<Debt>;
		update: (
			id: number,
			data: Partial<{
				title: string;
				description: string;
				personName: string;
				person_name: string;
				debtType: DebtType;
				debt_type: DebtType;
				totalAmount: Numeric;
				total_amount: Numeric;
				createdAt: string;
				created_at: string;
				dueDate: string;
				due_date: string;
				notes: string | null;
			}>,
		) => Promise<Debt>;
		cancel: (
			id: number,
			payload?: {
				reason?: string;
				notes?: string;
			},
		) => Promise<Debt>;
		addPayment: (
			id: number,
			payload: {
				paymentAmount?: Numeric;
				payment_amount?: Numeric;
				paymentDate?: string;
				payment_date?: string;
				paymentMethod?: string;
				payment_method?: string;
				notes?: string | null;
			},
		) => Promise<Debt>;
		markPaid: (
			id: number,
			payload?: {
				paymentDate?: string;
				payment_date?: string;
				paymentMethod?: string;
				payment_method?: string;
				notes?: string | null;
				createBalancingPayment?: boolean;
			},
		) => Promise<Debt>;
	};
	electronicServices: {
		getDashboard: (filters?: Filters) => Promise<Record<string, unknown>>;
		providers: {
			getAll: (
				filters?: Filters,
			) => Promise<ApiListResult<ElectronicServiceProvider>>;
			create: (
				data: Partial<ElectronicServiceProvider>,
			) => Promise<ElectronicServiceProvider>;
			update: (
				id: number,
				data: Partial<ElectronicServiceProvider>,
			) => Promise<ElectronicServiceProvider>;
		};
		catalog: {
			getAll: (
				filters?: Filters,
			) => Promise<ApiListResult<ElectronicServiceCatalogItem>>;
			create: (
				data: Partial<ElectronicServiceCatalogItem>,
			) => Promise<ElectronicServiceCatalogItem>;
			update: (
				id: number,
				data: Partial<ElectronicServiceCatalogItem>,
			) => Promise<ElectronicServiceCatalogItem>;
		};
		transactions: {
			getAll: (
				filters?: Filters,
			) => Promise<ApiListResult<ElectronicServiceTransaction>>;
			preview: (payload?: Record<string, unknown>) => Promise<Record<string, unknown>>;
			create: (
				payload?: Record<string, unknown>,
			) => Promise<ElectronicServiceTransaction>;
			reverse: (
				id: number,
				payload?: Record<string, unknown>,
			) => Promise<ElectronicServiceTransaction>;
			print: (id: number, language?: "en" | "ar") => Promise<{ cancelled: boolean }>;
		};
		settlements: {
			getAll: (
				filters?: Filters,
			) => Promise<ApiListResult<ElectronicProviderSettlement>>;
			create: (
				payload?: Record<string, unknown>,
			) => Promise<ElectronicProviderSettlement>;
		};
	};
	purchaseOrders: {
		getAll: (filters?: Filters) => Promise<ApiListResult<PurchaseOrder>>;
		create: (payload: {
			supplierId: number;
			items: Array<{
				inventoryItemId: number;
				quantity: number;
				unitCost: number;
				sellPrice?: number | null;
				priceChangeReason?: string | null;
				priceChangeType?: string | null;
			}>;
			amountPaid?: number;
			notes?: string;
			expectedDate?: string;
		}) => Promise<PurchaseOrder>;
		receive: (id: number) => Promise<PurchaseOrder>;
		pay: (id: number, amount: number) => Promise<PurchaseOrder>;
		delete: (id: number) => Promise<{ ok: boolean }>;
	};
	reports: {
		getFinancialDashboard: (
			payload?: ReportRequestPayload,
		) => Promise<Record<string, unknown>>;
		getOperationalReport: (
			payload?: ReportRequestPayload,
		) => Promise<Record<string, unknown>>;
		getDailySalesSummary: (
			payload?: ReportRequestPayload,
		) => Promise<Record<string, unknown>>;
		getWeeklyReport: (
			payload?: ReportRequestPayload,
		) => Promise<Record<string, unknown>>;
		getMonthlyProfitLoss: (
			payload?: ReportRequestPayload,
		) => Promise<Record<string, unknown>>;
		getIncomeStatement: (
			payload?: ReportRequestPayload,
		) => Promise<Record<string, unknown>>;
		getCashFlow: (
			payload?: ReportRequestPayload,
		) => Promise<Record<string, unknown>>;
		getSalesDetail: (
			payload?: ReportRequestPayload,
		) => Promise<Record<string, unknown>>;
		getProductPerformance: (
			payload?: ReportRequestPayload,
		) => Promise<Record<string, unknown>>;
		getRepairJobsFinancial: (
			payload?: ReportRequestPayload,
		) => Promise<Record<string, unknown>>;
		getTaxReport: (
			payload?: ReportRequestPayload,
		) => Promise<Record<string, unknown>>;
		getInventoryValuation: (
			payload?: ReportRequestPayload,
		) => Promise<Record<string, unknown>>;
		getExpenseFinancial: (
			payload?: ReportRequestPayload,
		) => Promise<Record<string, unknown>>;
		getSupplierPurchasing: (
			payload?: ReportRequestPayload,
		) => Promise<Record<string, unknown>>;
		getSupplierDebits: (
			payload?: ReportRequestPayload,
		) => Promise<Record<string, unknown>>;
		getCustomerRevenue: (
			payload?: ReportRequestPayload,
		) => Promise<Record<string, unknown>>;
		getCashierShift: (
			payload?: ReportRequestPayload,
		) => Promise<Record<string, unknown>>;
		getYearlySummary: (
			payload?: ReportRequestPayload,
		) => Promise<Record<string, unknown>>;
		getElectronicServices: (
			payload?: ReportRequestPayload,
		) => Promise<Record<string, unknown>>;
		getIncomeReport: (
			dateRange?: DateRange,
		) => Promise<Record<string, unknown>>;
		getExpenseReport: (
			dateRange?: DateRange,
		) => Promise<Record<string, unknown>>;
		getProfitLoss: (dateRange?: DateRange) => Promise<Record<string, unknown>>;
		getInventoryReport: () => Promise<Record<string, unknown>>;
		getRepairPerformance: (
			dateRange?: DateRange,
		) => Promise<Record<string, unknown>>;
		exportReport: (
			type: string,
			dateRange?: DateRange,
			format?: "pdf" | "csv",
			language?: string,
		) => Promise<{ cancelled: boolean; path?: string }>;
	};
	audit: {
		getLogs: (filters?: Filters) => Promise<ApiListResult<AuditLogEntry>>;
		getFilters: () => Promise<{
			users: Array<{ userId: number; userName: string; userRole: string }>;
			modules: string[];
			actions: string[];
		}>;
		getSummary: () => Promise<AuditLogSummary>;
		getCashierActivity: () => Promise<{ rows: CashierActivityRow[] }>;
		exportCsv: (
			filters?: Filters,
		) => Promise<
			{ cancelled: true } | { cancelled: false; path: string; rows: number }
		>;
	};
	settings: {
		get: () => Promise<AppSettings>;
		update: (data: Partial<AppSettings>) => Promise<AppSettings>;
		backupDatabase: (payload?: {
			filePath?: string;
			folderPath?: string;
		}) => Promise<{ cancelled: boolean; path?: string }>;
		pickShopLogo: () => Promise<{ cancelled: boolean; path?: string }>;
		pickReportFolder: () => Promise<{ cancelled: boolean; path?: string }>;
		restoreDatabase: (
			filePath?: string,
		) => Promise<{
			cancelled: boolean;
			restoredFrom?: string;
			preRestoreBackupPath?: string | null;
			migrationReport?: {
				fromVersion?: number | null;
				toVersion?: number | null;
				migrationsRun?: string[];
				tablesAdded?: string[];
				columnsAdded?: string[];
				indexesAdded?: string[];
				repairCounts?: Record<string, number>;
				mediaMigrationReport?: Record<string, unknown>;
				repairedRecords?: number;
				backupPath?: string | null;
				warnings?: string[];
				errors?: string[];
			};
			mediaValidationReport?: {
				productImages: number;
				repairImages: number;
				missingProductImages: number;
				missingRepairImages: number;
				missingImages: number;
			};
		}>;
	};
	appConfig: {
		get: () => Promise<AppConfig>;
		update: (data: Partial<AppConfig>) => Promise<AppConfig>;
	};
	technicians: {
		getAll: (filters?: Filters) => Promise<ApiListResult<Technician>>;
		create: (data: Partial<Technician>) => Promise<Technician>;
		update: (id: number, data: Partial<Technician>) => Promise<Technician>;
		delete: (id: number) => Promise<{ ok: boolean }>;
	};
	suppliers: {
		getAll: (filters?: Filters) => Promise<ApiListResult<Supplier>>;
		create: (data: Partial<Supplier>) => Promise<Supplier>;
		update: (id: number, data: Partial<Supplier>) => Promise<Supplier>;
		delete: (id: number) => Promise<{ ok: boolean }>;
	};
	system: {
		getDatabasePath: () => Promise<{ path: string }>;
		getPrinters: () => Promise<SystemPrinter[]>;
		setMenuLanguage: (
			language: "ar" | "en",
		) => Promise<{ ok: boolean; language: "ar" | "en" }>;
	};
	onMenuAction: (
		callback: (
			event:
				| "new-record"
				| "focus-search"
				| "navigate"
				| "quick-action:new-maintenance"
				| "quick-action:new-sale"
				| "quick-action:new-product"
				| "quick-action:new-customer"
				| "quick-action:new-supplier"
				| "quick-action:new-expense"
				| "quick-action:new-debt"
				| "quick-action:new-purchase-order"
				| "quick-action:open-settings"
				| "quick-action:open-reports"
				| "quick-action:focus-search",
			...args: any[]
		) => void,
	) => () => void;
	onDataChanged: (callback: (payload: DataChangeEvent) => void) => () => void;
};
