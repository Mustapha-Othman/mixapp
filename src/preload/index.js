import { contextBridge, ipcRenderer } from "electron";

const invoke = (channel, payload) => ipcRenderer.invoke(channel, payload);

contextBridge.exposeInMainWorld("api", {
	bootstrap: () => invoke("api:bootstrap"),
	license: {
		getStatus: () => invoke("api:license:getStatus"),
		activateOnline: (payload) => invoke("api:license:activateOnline", payload || {}),
		generateChallenge: (activationCode = "") => invoke("api:license:generateChallenge", { activationCode }),
		saveChallenge: (activationCode = "") => invoke("api:license:saveChallenge", { activationCode }),
		importLicense: (filePath) => invoke("api:license:import", { filePath }),
		contactSupport: () => invoke("api:license:contactSupport"),
		clear: (pin) => invoke("api:license:clear", { pin }),
	},
	app: {
		quit: () => invoke("api:app:quit"),
	},
	auth: {
		status: () => invoke("api:auth:status"),
		login: (username, password) => invoke("api:auth:login", { username, password }),
		loginPin: (username, pin) => invoke("api:auth:loginPin", { username, pin }),
		logout: () => invoke("api:auth:logout"),
		changePassword: (currentPassword, nextPassword) =>
			invoke("api:auth:changePassword", { currentPassword, nextPassword }),
		users: {
			getAll: () => invoke("api:auth:users:getAll"),
			create: (data) => invoke("api:auth:users:create", data),
			update: (id, data) => invoke("api:auth:users:update", { id, data }),
			delete: (id) => invoke("api:auth:users:delete", { id }),
		},
	},
	dashboard: {
		getOverview: () => invoke("api:dashboard:getOverview"),
		getFocus: () => invoke("api:dashboard:getFocus"),
	},
	customers: {
		getAll: (filters = {}) => invoke("api:customers:getAll", filters),
		getById: (id) => invoke("api:customers:getById", { id }),
		create: (data) => invoke("api:customers:create", data),
		update: (id, data) => invoke("api:customers:update", { id, data }),
		delete: (id) => invoke("api:customers:delete", { id }),
	},
	whatsapp: {
		sendCustomerMessage: (payload) => invoke("api:whatsapp:sendCustomerMessage", payload || {}),
		sendBroadcast: (payload) => invoke("api:whatsapp:sendBroadcast", payload || {}),
		getDiagnostics: (payload = {}) => invoke("api:whatsapp:getDiagnostics", payload || {}),
	},
	repairs: {
		getAll: (filters = {}) => invoke("api:repairs:getAll", filters),
		getById: (id) => invoke("api:repairs:getById", { id }),
		create: (data) => invoke("api:repairs:create", data),
		update: (id, data) => invoke("api:repairs:update", { id, data }),
		delete: (id) => invoke("api:repairs:delete", { id }),
		updateStatus: (id, status, note = null) => invoke("api:repairs:updateStatus", { id, status, note }),
		addPart: (repairId, inventoryItemId, qty, unitCost = null, partName = null) =>
			invoke("api:repairs:addPart", {
				repairId,
				inventoryItemId,
				qty,
				unitCost,
				partName,
			}),
		deletePart: (repairPartId) => invoke("api:repairs:deletePart", { repairPartId }),
		addService: (repairId, data) => invoke("api:repairs:addService", { repairId, data }),
		updateService: (serviceId, data) => invoke("api:repairs:updateService", { serviceId, data }),
		deleteService: (serviceId) => invoke("api:repairs:deleteService", { serviceId }),
		listServiceCatalog: (filters = {}) => invoke("api:repairs:listServiceCatalog", filters),
		createServiceCatalogItem: (data) => invoke("api:repairs:createServiceCatalogItem", data),
		updateServiceCatalogItem: (id, data) => invoke("api:repairs:updateServiceCatalogItem", { id, data }),
		addPhoto: (payload) => invoke("api:repairs:addPhoto", payload),
		deletePhoto: (photoId) => invoke("api:repairs:deletePhoto", { photoId }),
		refund: (id, amount = null, reason = null, pin = null, options = {}) =>
			invoke("api:repairs:refund", { id, amount, reason, pin, ...options }),
		revealPin: (id) => invoke("api:repairs:revealPin", { id }),
		generateTicketPdf: (id) => invoke("api:repairs:generateTicketPdf", { id }),
	},
	inventory: {
		pickImage: () => invoke("api:inventory:pickImage"),
		saveCapturedImage: (dataUrl) => invoke("api:inventory:saveCapturedImage", { dataUrl }),
		barcodePrinted: (payload) => invoke("api:inventory:barcodePrinted", payload || {}),
		getAll: (filters = {}) => invoke("api:inventory:getAll", filters),
		getPosProducts: (filters = {}) => invoke("api:inventory:getPosProducts", filters),
		getStockCounts: (filters = {}) => invoke("api:inventory:getStockCounts", filters),
		getByCode: (code) => invoke("api:inventory:getByCode", { code }),
		categories: {
			getAll: () => invoke("api:inventory:categories:getAll"),
			create: (data) => invoke("api:inventory:categories:create", data),
			update: (id, data) => invoke("api:inventory:categories:update", { id, data }),
			delete: (id) => invoke("api:inventory:categories:delete", { id }),
		},
		getById: (id) => invoke("api:inventory:getById", { id }),
		create: (data) => invoke("api:inventory:create", data),
		update: (id, data) => invoke("api:inventory:update", { id, data }),
		ensureBarcode: (id) => invoke("api:inventory:ensureBarcode", { id }),
		delete: (id) => invoke("api:inventory:delete", { id }),
		adjustStock: (id, adjustment, reason, note = null, metadata = {}) =>
			invoke("api:inventory:adjustStock", { id, adjustment, reason, note, metadata }),
		createAdjustment: (payload = {}) => invoke("api:inventory:createAdjustment", payload),
		createDamagedStock: (payload = {}) => invoke("api:inventory:createDamagedStock", payload),
		getLowStock: () => invoke("api:inventory:getLowStock"),
		getLowStockSummary: (payload = {}) => invoke("api:inventory:getLowStockSummary", payload),
		getInventoryAdjustments: (filters = {}) => invoke("api:inventory:getInventoryAdjustments", filters),
		getDamagedStock: (filters = {}) => invoke("api:inventory:getDamagedStock", filters),
		getAdjustments: (filters = {}) => invoke("api:inventory:getAdjustments", filters),
		getPriceHistory: (inventoryItemId, filters = {}) =>
			invoke("api:inventory:getPriceHistory", { inventoryItemId, filters }),
		exportPriceHistoryCsv: (inventoryItemId, language) =>
			invoke("api:inventory:exportPriceHistoryCsv", {
				inventoryItemId,
				language,
			}),
		printPriceHistory: (inventoryItemId, language) =>
			invoke("api:inventory:printPriceHistory", { inventoryItemId, language }),
		importCsv: () => invoke("api:inventory:importCsv"),
		exportCsv: () => invoke("api:inventory:exportCsv"),
	},
	sales: {
		getAll: (filters = {}) => invoke("api:sales:getAll", filters),
		getById: (id) => invoke("api:sales:getById", { id }),
		create: (cartData) => invoke("api:sales:create", cartData),
		park: (payload) => invoke("api:sales:park", payload),
		getParked: (filters = {}) => invoke("api:sales:getParked", filters),
		resumeParked: (id) => invoke("api:sales:resumeParked", { id }),
		deleteParked: (id) => invoke("api:sales:deleteParked", { id }),
		getLoyalty: (customerId) => invoke("api:sales:getLoyalty", { customerId }),
		void: (id, pin = null) => invoke("api:sales:void", { id, pin }),
		returnItems: (payload) => invoke("api:sales:returnItems", payload),
	},
	refunds: {
		getAll: (filters = {}) => invoke("api:refunds:getAll", filters),
		getById: (id) => invoke("api:refunds:getById", { id }),
		print: (id) => invoke("api:refunds:print", { id }),
		generatePdf: (id) => invoke("api:refunds:generatePdf", { id }),
	},
	invoices: {
		getAll: (filters = {}) => invoke("api:invoices:getAll", filters),
		getById: (id) => invoke("api:invoices:getById", { id }),
		create: (data) => invoke("api:invoices:create", data),
		update: (id, data) => invoke("api:invoices:update", { id, data }),
		delete: (id) => invoke("api:invoices:delete", { id }),
		print: (id, language) => invoke("api:invoices:print", { id, language }),
		generatePdf: (id, language) => invoke("api:invoices:generatePdf", { id, language }),
		updateStatus: (id, status) => invoke("api:invoices:updateStatus", { id, status }),
	},
	expenses: {
		getAll: (filters = {}) => invoke("api:expenses:getAll", filters),
		categories: {
			getAll: () => invoke("api:expenses:categories:getAll"),
			create: (data) => invoke("api:expenses:categories:create", data),
			update: (id, data) => invoke("api:expenses:categories:update", { id, data }),
			delete: (id) => invoke("api:expenses:categories:delete", { id }),
		},
		pickReceiptImage: () => invoke("api:expenses:pickReceiptImage"),
		create: (data) => invoke("api:expenses:create", data),
		update: (id, data) => invoke("api:expenses:update", { id, data }),
		delete: (id) => invoke("api:expenses:delete", { id }),
	},
	debts: {
		getAll: (filters = {}) => invoke("api:debts:getAll", filters),
		getById: (id) => invoke("api:debts:getById", { id }),
		create: (data) => invoke("api:debts:create", data),
		update: (id, data) => invoke("api:debts:update", { id, data }),
		cancel: (id, payload = {}) => invoke("api:debts:cancel", { id, ...payload }),
		addPayment: (id, payload = {}) => invoke("api:debts:addPayment", { id, ...payload }),
		markPaid: (id, payload = {}) => invoke("api:debts:markPaid", { id, ...payload }),
	},
	electronicServices: {
		getDashboard: (filters = {}) => invoke("api:electronicServices:dashboard", filters),
		providers: {
			getAll: (filters = {}) => invoke("api:electronicServices:providers:getAll", filters),
			create: (data) => invoke("api:electronicServices:providers:create", data),
			update: (id, data) => invoke("api:electronicServices:providers:update", { id, data }),
		},
		catalog: {
			getAll: (filters = {}) => invoke("api:electronicServices:catalog:getAll", filters),
			create: (data) => invoke("api:electronicServices:catalog:create", data),
			update: (id, data) => invoke("api:electronicServices:catalog:update", { id, data }),
		},
		transactions: {
			getAll: (filters = {}) => invoke("api:electronicServices:transactions:getAll", filters),
			preview: (payload = {}) => invoke("api:electronicServices:transactions:preview", payload),
			create: (payload = {}) => invoke("api:electronicServices:transactions:create", payload),
			reverse: (id, payload = {}) => invoke("api:electronicServices:transactions:reverse", { id, ...payload }),
			print: (id, language) => invoke("api:electronicServices:transactions:print", { id, language }),
		},
		settlements: {
			getAll: (filters = {}) => invoke("api:electronicServices:settlements:getAll", filters),
			create: (payload = {}) => invoke("api:electronicServices:settlements:create", payload),
		},
	},
	purchaseOrders: {
		getAll: (filters = {}) => invoke("api:purchaseOrders:getAll", filters),
		create: (data) => invoke("api:purchaseOrders:create", data),
		receive: (id) => invoke("api:purchaseOrders:receive", { id }),
		delete: (id) => invoke("api:purchaseOrders:delete", { id }),
		pay: (id, amount) => invoke("api:purchaseOrders:pay", { id, amount }),
	},
	reports: {
		getFinancialDashboard: (payload = {}) => invoke("api:reports:getFinancialDashboard", payload),
		getOperationalReport: (payload = {}) => invoke("api:reports:getOperationalReport", payload),
		getDailySalesSummary: (payload = {}) => invoke("api:reports:getDailySalesSummary", payload),
		getWeeklyReport: (payload = {}) => invoke("api:reports:getWeeklyReport", payload),
		getMonthlyProfitLoss: (payload = {}) => invoke("api:reports:getMonthlyProfitLoss", payload),
		getIncomeStatement: (payload = {}) => invoke("api:reports:getIncomeStatement", payload),
		getCashFlow: (payload = {}) => invoke("api:reports:getCashFlow", payload),
		getSalesDetail: (payload = {}) => invoke("api:reports:getSalesDetail", payload),
		getProductPerformance: (payload = {}) => invoke("api:reports:getProductPerformance", payload),
		getRepairJobsFinancial: (payload = {}) => invoke("api:reports:getRepairJobsFinancial", payload),
		getTaxReport: (payload = {}) => invoke("api:reports:getTaxReport", payload),
		getInventoryValuation: (payload = {}) => invoke("api:reports:getInventoryValuation", payload),
		getExpenseFinancial: (payload = {}) => invoke("api:reports:getExpenseFinancial", payload),
		getSupplierPurchasing: (payload = {}) => invoke("api:reports:getSupplierPurchasing", payload),
		getSupplierDebits: (payload = {}) => invoke("api:reports:getSupplierDebits", payload),
		getCustomerRevenue: (payload = {}) => invoke("api:reports:getCustomerRevenue", payload),
		getCashierShift: (payload = {}) => invoke("api:reports:getCashierShift", payload),
		getYearlySummary: (payload = {}) => invoke("api:reports:getYearlySummary", payload),
		getElectronicServices: (payload = {}) => invoke("api:reports:getElectronicServices", payload),
		getIncomeReport: (dateRange = {}) => invoke("api:reports:getIncomeReport", { dateRange }),
		getExpenseReport: (dateRange = {}) => invoke("api:reports:getExpenseReport", { dateRange }),
		getProfitLoss: (dateRange = {}) => invoke("api:reports:getProfitLoss", { dateRange }),
		getInventoryReport: () => invoke("api:reports:getInventoryReport"),
		getRepairPerformance: (dateRange = {}) => invoke("api:reports:getRepairPerformance", { dateRange }),
		exportReport: (type, dateRange = {}, format = "pdf", language = "en") =>
			invoke("api:reports:exportReport", { type, dateRange, format, language }),
	},
	audit: {
		getLogs: (filters = {}) => invoke("api:audit:getLogs", filters),
		getFilters: () => invoke("api:audit:getFilters"),
		getSummary: () => invoke("api:audit:getSummary"),
		getCashierActivity: () => invoke("api:audit:getCashierActivity"),
		exportCsv: (filters = {}) => invoke("api:audit:exportCsv", filters),
	},
	settings: {
		get: () => invoke("api:settings:get"),
		update: (data) => invoke("api:settings:update", data),
		backupDatabase: (payload = {}) => invoke("api:settings:backupDatabase", payload),
		pickShopLogo: () => invoke("api:settings:pickShopLogo"),
		pickReportFolder: () => invoke("api:settings:pickReportFolder"),
		restoreDatabase: (filePath) => invoke("api:settings:restoreDatabase", { filePath }),
		resetDatabase: (pin) => invoke("api:settings:resetDatabase", { pin }),
	},
	appConfig: {
		get: () => invoke("api:appConfig:get"),
		update: (data) => invoke("api:appConfig:update", data),
	},
	updates: {
		checkForUpdates: () => invoke("api:updates:check"),
		downloadUpdate: () => invoke("api:updates:download"),
		installDownloadedUpdate: () => invoke("api:updates:install"),
		getUpdateStatus: () => invoke("api:updates:getStatus"),
		onUpdateStatus: (callback) => {
			if (typeof callback !== "function") {
				return () => {};
			}
			const listener = (_event, status) => callback(status);
			ipcRenderer.on("update:status", listener);
			return () => {
				ipcRenderer.removeListener("update:status", listener);
			};
		},
		onUpdateProgress: (callback) => {
			if (typeof callback !== "function") {
				return () => {};
			}
			const listener = (_event, progress) => callback(progress);
			ipcRenderer.on("update:progress", listener);
			return () => {
				ipcRenderer.removeListener("update:progress", listener);
			};
		},
	},
	technicians: {
		getAll: (filters = {}) => invoke("api:technicians:getAll", filters),
		create: (data) => invoke("api:technicians:create", data),
		update: (id, data) => invoke("api:technicians:update", { id, data }),
		delete: (id) => invoke("api:technicians:delete", { id }),
	},
	suppliers: {
		getAll: (filters = {}) => invoke("api:suppliers:getAll", filters),
		create: (data) => invoke("api:suppliers:create", data),
		update: (id, data) => invoke("api:suppliers:update", { id, data }),
		delete: (id) => invoke("api:suppliers:delete", { id }),
	},
	system: {
		whenReady: () => invoke("api:system:whenReady"),
		getDatabasePath: () => invoke("api:system:getDatabasePath"),
		getPrinters: () => invoke("api:system:getPrinters"),
		setMenuLanguage: (language) => invoke("api:system:setMenuLanguage", { language }),
	},
	checkForUpdates: () => invoke("api:updates:check"),
	downloadUpdate: () => invoke("api:updates:download"),
	installDownloadedUpdate: () => invoke("api:updates:install"),
	getUpdateStatus: () => invoke("api:updates:getStatus"),
	onUpdateStatus: (callback) => {
		if (typeof callback !== "function") {
			return () => {};
		}
		const listener = (_event, status) => callback(status);
		ipcRenderer.on("update:status", listener);
		return () => {
			ipcRenderer.removeListener("update:status", listener);
		};
	},
	onUpdateProgress: (callback) => {
		if (typeof callback !== "function") {
			return () => {};
		}
		const listener = (_event, progress) => callback(progress);
		ipcRenderer.on("update:progress", listener);
		return () => {
			ipcRenderer.removeListener("update:progress", listener);
		};
	},
	onMenuAction: (callback) => {
		if (typeof callback !== "function") {
			return () => {};
		}

		const newRecordListener = () => callback("new-record");
		const focusSearchListener = () => callback("focus-search");
		const navigateListener = (_event, page) => callback("navigate", page);
		const quickActionChannels = [
			"quick-action:new-maintenance",
			"quick-action:new-sale",
			"quick-action:new-product",
			"quick-action:new-customer",
			"quick-action:new-supplier",
			"quick-action:new-expense",
			"quick-action:new-debt",
			"quick-action:new-purchase-order",
			"quick-action:open-settings",
			"quick-action:open-reports",
			"quick-action:focus-search",
		];
		const quickActionListeners = quickActionChannels.map((channel) => {
			const listener = () => callback(channel);
			ipcRenderer.on(channel, listener);
			return { channel, listener };
		});

		ipcRenderer.on("menu:new-record", newRecordListener);
		ipcRenderer.on("menu:focus-search", focusSearchListener);
		ipcRenderer.on("menu:navigate", navigateListener);

		return () => {
			ipcRenderer.removeListener("menu:new-record", newRecordListener);
			ipcRenderer.removeListener("menu:focus-search", focusSearchListener);
			ipcRenderer.removeListener("menu:navigate", navigateListener);
			quickActionListeners.forEach(({ channel, listener }) => {
				ipcRenderer.removeListener(channel, listener);
			});
		};
	},
	onDataChanged: (callback) => {
		if (typeof callback !== "function") {
			return () => {};
		}

		const listener = (_event, payload) => callback(payload);
		ipcRenderer.on("data:changed", listener);

		return () => {
			ipcRenderer.removeListener("data:changed", listener);
		};
	},
});
