import {
	AlertTriangle,
	Download,
	Edit,
	FolderSearch,
	GlobeIcon,
	GlobeOff,
	HardDriveDownload,
	HardDriveUpload,
	Image,
	ImageUp,
	Import,
	Plus,
	RefreshCw,
	Save,
	Trash,
	Trash2,
	Upload,
} from "lucide-react";
import { memo, useCallback, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { useShallow } from "zustand/react/shallow";
import { cn } from "../../lib/utils";
import type {
	AppConfig,
	AuthUser,
	ExpenseCategoryOption,
	InventoryCategoryOption,
	LicenseStatus,
	Supplier,
	SystemPrinter,
	Technician,
	UnoLiteSystemApi,
	UpdateProgress,
	UpdateStatus,
	UserRole,
} from "../../types/database";
import Modal from "../components/Modal";
import { useLang } from "../hooks/useLang";
import { formatShortcut, QUICK_ACTIONS } from "../quickActions";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useAuthStore } from "../stores/authStore";
import { useFormsStore } from "../stores/formsStore";
import { useOperationsStore } from "../stores/operationsStore";
import { useUiStore } from "../stores/uiStore";
import { toFileImageSrc } from "../utils/fileImageSrc";

const cx = (...classes: Array<string | false | null | undefined>) => classes.filter(Boolean).join(" ");

const isValidOptionalPin = (value: string) => {
	const pin = `${value ?? ""}`.trim();
	return pin.length === 0 || /^\d{4,6}$/.test(pin);
};

type SettingsTabKey = "store" | "operations" | "people-catalog" | "system-data" | "updates" | "license" | "shortcuts";

const SETTINGS_TAB_KEYS: SettingsTabKey[] = [
	"store",
	"operations",
	"people-catalog",
	"system-data",
	"updates",
	"license",
	"shortcuts",
];

type SettingsAppConfigDraft = {
	[K in keyof AppConfig]?: AppConfig[K] | string;
};

const USER_ROLE_VALUES = ["ADMIN", "CASHIER", "TECHNICIAN"] as const satisfies readonly UserRole[];
const isUserRole = (value: string): value is UserRole => USER_ROLE_VALUES.includes(value as UserRole);

const isScannerMode = (value: string): value is AppConfig["scannerMode"] => value === "HID" || value === "WEBCAM";
const isPerformanceMode = (value: string): value is AppConfig["performanceMode"] =>
	value === "STANDARD" || value === "LOW_RESOURCE";
const isPrinterMode = (value: string): value is AppConfig["printerMode"] => value === "STANDARD" || value === "THERMAL";
const isThermalPaperSize = (value: string): value is AppConfig["thermalPaperSize"] =>
	value === "58mm" || value === "80mm";
const isWalletWithdrawalPolicy = (value: string): value is AppConfig["electronicWalletWithdrawalPolicy"] =>
	value === "NET_AMOUNT" || value === "FULL_AMOUNT_PLUS_FEE";

const toAppConfigUpdatePayload = (draft: SettingsAppConfigDraft | null): Partial<AppConfig> => {
	if (!draft) {
		return {};
	}
	const payload = { ...draft } as Partial<AppConfig>;
	if (draft.scannerMode !== undefined) {
		if (isScannerMode(draft.scannerMode)) payload.scannerMode = draft.scannerMode;
		else delete payload.scannerMode;
	}
	if (draft.performanceMode !== undefined) {
		if (isPerformanceMode(`${draft.performanceMode}`)) {
			payload.performanceMode = `${draft.performanceMode}` as AppConfig["performanceMode"];
		}
		else delete payload.performanceMode;
	}
	if (draft.printerMode !== undefined) {
		if (isPrinterMode(draft.printerMode)) payload.printerMode = draft.printerMode;
		else delete payload.printerMode;
	}
	if (draft.thermalPaperSize !== undefined) {
		if (isThermalPaperSize(draft.thermalPaperSize)) {
			payload.thermalPaperSize = draft.thermalPaperSize;
		} else {
			delete payload.thermalPaperSize;
		}
	}
	if (draft.electronicWalletWithdrawalPolicy !== undefined) {
		if (isWalletWithdrawalPolicy(draft.electronicWalletWithdrawalPolicy)) {
			payload.electronicWalletWithdrawalPolicy = draft.electronicWalletWithdrawalPolicy;
		} else {
			delete payload.electronicWalletWithdrawalPolicy;
		}
	}
	return payload;
};

const resolveSettingsTabFromSearch = (search: string): SettingsTabKey | null => {
	const requestedTab = new URLSearchParams(search).get("tab");
	if (!requestedTab) {
		return null;
	}
	return SETTINGS_TAB_KEYS.includes(requestedTab as SettingsTabKey) ? (requestedTab as SettingsTabKey) : null;
};

type PeopleCatalogTabKey = "users" | "categories" | "technicians" | "suppliers";

const REPORT_SETTINGS_DEFAULTS: Pick<
	AppConfig,
	| "reportThresholdCashDifferenceRiskAmount"
	| "reportThresholdExpenseRatioWatchPercent"
	| "reportThresholdExpenseRatioRiskPercent"
	| "reportThresholdLowStockRiskCount"
	| "reportThresholdDeadStockRiskCount"
	| "reportThresholdRepairBacklogInProgressCount"
	| "reportThresholdDataQualityWatchScore"
	| "reportThresholdDataQualityRiskScore"
	| "reportTargetRepairCompletionRatePercent"
	| "reportTargetNetCashFlowAmount"
	| "reportTargetRevenueAmount"
	| "reportTargetTransactionsCount"
	| "reportTargetNetProfitAmount"
	| "dashboardCashCriticalAmount"
	| "dashboardCashWarningAmount"
	| "dashboardOutstandingRepairCriticalAmount"
	| "dashboardOutstandingRepairWarningAmount"
	| "dashboardLowStockCountCritical"
	| "dashboardLowStockCountWarning"
	| "dashboardLowStockValueCriticalAmount"
	| "dashboardLowStockValueWarningAmount"
> = {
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

function SettingsPage() {
	const { t } = useLang();
	const location = useLocation();
	const { uiLanguage, setUiLanguage, uiTheme, setUiTheme, setIsTechnicianModalOpen, setIsSupplierModalOpen } =
		useUiStore(
			useShallow((state) => ({
				uiLanguage: state.uiLanguage,
				setUiLanguage: state.setUiLanguage,
				uiTheme: state.uiTheme,
				setUiTheme: state.setUiTheme,
				setIsTechnicianModalOpen: state.setIsTechnicianModalOpen,
				setIsSupplierModalOpen: state.setIsSupplierModalOpen,
			})),
		);
	const {
		settingsForm,
		setSettingsForm,
		setEditingTechnicianId,
		setTechnicianForm,
		setEditingSupplierId,
		setSupplierForm,
	} = useFormsStore(
		useShallow((state) => ({
			settingsForm: state.settingsForm,
			setSettingsForm: state.setSettingsForm,
			setEditingTechnicianId: state.setEditingTechnicianId,
			setTechnicianForm: state.setTechnicianForm,
			setEditingSupplierId: state.setEditingSupplierId,
			setSupplierForm: state.setSupplierForm,
		})),
	);
	const { authUsers, setAuthUsers, authUserForm, setAuthUserForm } = useAuthStore(
		useShallow((state) => ({
			authUsers: state.authUsers,
			setAuthUsers: state.setAuthUsers,
			authUserForm: state.authUserForm,
			setAuthUserForm: state.setAuthUserForm,
		})),
	);
	const { technicians, suppliers } = useOperationsStore(
		useShallow((state) => ({
			technicians: state.technicians,
			suppliers: state.suppliers,
		})),
	);

	const {
		saveSettings,
		runTask,
		api,
		loadSettingsLists,
		loadInventory,
		refreshBootstrap,
		isAdmin,
		currentUser,
		toggleUserActivation,
		deleteUserAccount,
	} = useAppActionsStore(
		useShallow((state) => ({
			saveSettings: state.actions.saveSettings,
			runTask: state.actions.runTask,
			api: state.actions.api,
			loadSettingsLists: state.actions.loadSettingsLists,
			loadInventory: state.actions.loadInventory,
			refreshBootstrap: state.actions.refreshBootstrap,
			isAdmin: state.actions.isAdmin,
			currentUser: state.actions.currentUser,
			toggleUserActivation: state.actions.toggleUserActivation,
			deleteUserAccount: state.actions.deleteUserAccount,
		})),
	);

	const [settingsTab, setSettingsTab] = useState<SettingsTabKey>(
		resolveSettingsTabFromSearch(location.search) || "store",
	);
	const [peopleCatalogTab, setPeopleCatalogTab] = useState<PeopleCatalogTabKey>("users");
	const [appConfig, setAppConfig] = useState<SettingsAppConfigDraft | null>(null);
	const [availablePrinters, setAvailablePrinters] = useState<SystemPrinter[]>([]);
	const [isLoadingPrinters, setIsLoadingPrinters] = useState(false);
	const [editingAuthUserId, setEditingAuthUserId] = useState<number | null>(null);
	const [clearAuthUserPinOnSave, setClearAuthUserPinOnSave] = useState(false);
	const [licenseActivationCode, setLicenseActivationCode] = useState("");
	const [licenseActivationEndpoint, setLicenseActivationEndpoint] = useState("");
	const [inventoryCategories, setInventoryCategories] = useState<InventoryCategoryOption[]>([]);
	const [expenseCategories, setExpenseCategories] = useState<ExpenseCategoryOption[]>([]);
	const [licenseStatus, setLicenseStatus] = useState<LicenseStatus | null>(null);
	const [updateStatus, setUpdateStatus] = useState<UpdateStatus | null>(null);
	const [updateProgress, setUpdateProgress] = useState<UpdateProgress | null>(null);
	const [inventoryCategoryDraftName, setInventoryCategoryDraftName] = useState("");
	const [editingInventoryCategoryId, setEditingInventoryCategoryId] = useState<number | null>(null);
	const [expenseCategoryDraftName, setExpenseCategoryDraftName] = useState("");
	const [editingExpenseCategoryId, setEditingExpenseCategoryId] = useState<number | null>(null);
	const [isUserModalOpen, setIsUserModalOpen] = useState(false);
	const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
	const [isExpenseCategoryModalOpen, setIsExpenseCategoryModalOpen] = useState(false);
	const [isResetDbModalOpen, setIsResetDbModalOpen] = useState(false);
	const [resetDbPin, setResetDbPin] = useState("");
	const [isClearLicenseModalOpen, setIsClearLicenseModalOpen] = useState(false);
	const [clearLicensePin, setClearLicensePin] = useState("");
	const [settingsBaseline, setSettingsBaseline] = useState("");
	const [appConfigBaseline, setAppConfigBaseline] = useState("");
	const settingsText = (en: string, ar: string) => (uiLanguage === "ar" ? ar : en);
	const isArabic = uiLanguage === "ar";
	const resetReportSettingsToDefaults = () => {
		setAppConfig((prev) => ({
			...(prev || {}),
			...REPORT_SETTINGS_DEFAULTS,
		}));
	};

	const resetAuthUserDraft = () => {
		setAuthUserForm({
			username: "",
			displayName: "",
			password: "",
			role: "CASHIER",
		});
		setEditingAuthUserId(null);
		setClearAuthUserPinOnSave(false);
	};

	const reloadAuthUsers = async () => {
		if (!isAdmin) {
			setAuthUsers([]);
			return;
		}
		const users = await api.auth.users.getAll();
		setAuthUsers(users);
	};

	const resetInventoryCategoryDraft = () => {
		setInventoryCategoryDraftName("");
		setEditingInventoryCategoryId(null);
	};

	const resetExpenseCategoryDraft = () => {
		setExpenseCategoryDraftName("");
		setEditingExpenseCategoryId(null);
	};

	const reloadInventoryCategories = async () => {
		if (!isAdmin) {
			setInventoryCategories([]);
			return;
		}
		const rows = await api.inventory.categories.getAll();
		setInventoryCategories(rows || []);
	};

	const reloadExpenseCategories = async () => {
		if (!isAdmin) {
			setExpenseCategories([]);
			return;
		}
		const rows = await api.expenses.categories.getAll();
		setExpenseCategories(rows || []);
	};

	const reloadLicenseStatus = async () => {
		const status = await api.license.getStatus();
		setLicenseStatus(status || null);
		setLicenseActivationEndpoint((previous) => (previous.trim() ? previous : status.activationEndpoint || ""));
		return status;
	};

	const activateLicenseOnline = () => {
		void runTask(async () => {
			const status = await api.license.activateOnline({
				activationCode: licenseActivationCode.trim(),
				endpoint: licenseActivationEndpoint.trim() || undefined,
			});
			setLicenseStatus(status || null);
			setLicenseActivationEndpoint((previous) => (previous.trim() ? previous : status.activationEndpoint || ""));
			return status;
		}, t("license.toast.activated"));
	};

	const saveLicenseChallenge = () => {
		void runTask(() => api.license.saveChallenge(licenseActivationCode.trim()), t("license.toast.challengeSaved"));
	};

	const importLicenseFile = () => {
		void runTask(async () => {
			const result = await api.license.importLicense();
			if (result.cancelled) {
				return result;
			}
			setLicenseStatus(result.status || null);
			setLicenseActivationEndpoint((previous) => (previous.trim() ? previous : result.status.activationEndpoint || ""));
			return result;
		}, t("license.toast.fileImported"));
	};

	const refreshUpdateStatus = useCallback(async () => {
		const status = await api.updates.getUpdateStatus();
		setUpdateStatus(status);
		return status;
	}, [api]);

	const checkForUpdates = () => {
		void runTask(
			async () => {
				const status = await api.updates.checkForUpdates();
				setUpdateStatus(status);
				return status;
			},
			settingsText("Update check completed.", "تم فحص التحديثات."),
		);
	};

	const downloadUpdate = () => {
		void runTask(
			async () => {
				const status = await api.updates.downloadUpdate();
				setUpdateStatus(status);
				return status;
			},
			settingsText("Update downloaded.", "تم تنزيل التحديث."),
		);
	};

	const installDownloadedUpdate = () => {
		const confirmed = window.confirm(
			settingsText(
				"The app will create a backup, launch the Windows installer, and quit. Continue?",
				"سيتم إنشاء نسخة احتياطية ثم تشغيل مثبت ويندوز وإغلاق البرنامج. هل تريد المتابعة؟",
			),
		);
		if (!confirmed) {
			return;
		}
		void runTask(
			async () => {
				const status = await api.updates.installDownloadedUpdate();
				setUpdateStatus(status);
				return status;
			},
			settingsText("Installer launched.", "تم تشغيل المثبت."),
		);
	};

	const formatLicenseDate = (value: string | null | undefined) => {
		const raw = `${value ?? ""}`.trim();
		if (!raw) {
			return "-";
		}
		const parsed = new Date(raw);
		if (Number.isNaN(parsed.getTime())) {
			return raw;
		}
		return parsed.toLocaleString(uiLanguage === "ar" ? "ar" : "en-US");
	};

	const submitAuthUser = () => {
		void runTask(
			async () => {
				if (!isAdmin) {
					throw new Error("settings.onlyAdminCanManageUserAccounts");
				}
				const username = authUserForm.username.trim();
				const displayName = authUserForm.displayName.trim();
				const pin = authUserForm.password.trim();
				if (!username) {
					throw new Error("validation.usernameRequired");
				}
				if (!isValidOptionalPin(pin)) {
					throw new Error("validation.pinOptionalDigits");
				}

				if (editingAuthUserId) {
					const updatePayload: Parameters<UnoLiteSystemApi["auth"]["users"]["update"]>[1] = {
						username,
						displayName,
						role: authUserForm.role,
						...(pin && !clearAuthUserPinOnSave ? { pin } : {}),
						...(clearAuthUserPinOnSave ? { pin: "" } : {}),
					};
					await api.auth.users.update(editingAuthUserId, updatePayload);
				} else {
					await api.auth.users.create({
						username,
						displayName,
						pin,
						role: authUserForm.role,
					});
				}

				resetAuthUserDraft();
				await reloadAuthUsers();
			},
			editingAuthUserId ? t("settings.userUpdated") : t("settings.userAccountCreated"),
		);
	};

	const beginEditAuthUser = (user: AuthUser) => {
		if (!isAdmin) {
			return;
		}
		setEditingAuthUserId(user.id);
		setClearAuthUserPinOnSave(false);
		setAuthUserForm({
			username: user.username || "",
			displayName: user.displayName || "",
			password: "",
			role: user.role || "CASHIER",
		});
	};

	const submitInventoryCategory = () => {
		void runTask(
			async () => {
				if (!isAdmin) {
					throw new Error("settings.onlyAdminCanManageCategories");
				}
				const name = inventoryCategoryDraftName.trim();
				if (!name) {
					throw new Error("settings.categoryNameRequired");
				}
				if (editingInventoryCategoryId) {
					await api.inventory.categories.update(editingInventoryCategoryId, {
						name,
					});
				} else {
					await api.inventory.categories.create({ name });
				}
				resetInventoryCategoryDraft();
				await Promise.all([reloadInventoryCategories(), refreshBootstrap(), loadInventory()]);
			},
			editingInventoryCategoryId ? t("settings.categoryUpdated") : t("settings.categoryCreated"),
		);
	};

	const beginEditInventoryCategory = (category: InventoryCategoryOption) => {
		if (!isAdmin) {
			return;
		}
		setEditingInventoryCategoryId(category.id);
		setInventoryCategoryDraftName(category.name);
		setIsCategoryModalOpen(true);
	};

	const removeInventoryCategory = (category: InventoryCategoryOption) => {
		if (!isAdmin) {
			return;
		}
		if (!window.confirm(`${t("settings.deleteCategoryConfirm")} "${category.name}"?`)) {
			return;
		}
		void runTask(async () => {
			await api.inventory.categories.delete(category.id);
			if (editingInventoryCategoryId === category.id) {
				resetInventoryCategoryDraft();
			}
			await Promise.all([reloadInventoryCategories(), refreshBootstrap(), loadInventory()]);
		}, t("settings.categoryDeleted"));
	};

	const submitExpenseCategory = () => {
		void runTask(
			async () => {
				if (!isAdmin) {
					throw new Error("settings.onlyAdminCanManageCategories");
				}
				const name = expenseCategoryDraftName.trim();
				if (!name) {
					throw new Error("settings.categoryNameRequired");
				}
				if (editingExpenseCategoryId) {
					await api.expenses.categories.update(editingExpenseCategoryId, {
						name,
					});
				} else {
					await api.expenses.categories.create({ name });
				}
				resetExpenseCategoryDraft();
				await Promise.all([reloadExpenseCategories(), refreshBootstrap(), loadSettingsLists()]);
			},
			editingExpenseCategoryId ? t("settings.categoryUpdated") : t("settings.categoryCreated"),
		);
	};

	const beginEditExpenseCategory = (category: ExpenseCategoryOption) => {
		if (!isAdmin) {
			return;
		}
		setEditingExpenseCategoryId(category.id);
		setExpenseCategoryDraftName(category.name);
		setIsExpenseCategoryModalOpen(true);
	};

	const removeExpenseCategory = (category: ExpenseCategoryOption) => {
		if (!isAdmin) {
			return;
		}
		if (!window.confirm(`${t("settings.deleteCategoryConfirm")} "${category.name}"?`)) {
			return;
		}
		void runTask(async () => {
			await api.expenses.categories.delete(category.id);
			if (editingExpenseCategoryId === category.id) {
				resetExpenseCategoryDraft();
			}
			await Promise.all([reloadExpenseCategories(), refreshBootstrap(), loadSettingsLists()]);
		}, t("settings.categoryDeleted"));
	};

	useEffect(() => {
		const requestedTab = resolveSettingsTabFromSearch(location.search);
		if (!requestedTab) {
			return;
		}
		setSettingsTab(requestedTab);
	}, [location.search]);

	useEffect(() => {
		let active = true;
		void api.appConfig
			.get()
			.then((payload: AppConfig) => {
				if (!active) {
					return;
				}
				setAppConfig(payload);
				setAppConfigBaseline(JSON.stringify(payload || {}));
			})
			.catch(() => {
				if (!active) {
					return;
				}
				setAppConfig(null);
			});
		return () => {
			active = false;
		};
	}, [api]);

	useEffect(() => {
		if (!settingsBaseline && settingsForm) {
			setSettingsBaseline(JSON.stringify(settingsForm));
		}
	}, [settingsBaseline, settingsForm]);

	useEffect(() => {
		if (settingsTab !== "operations") {
			return;
		}
		let active = true;
		setIsLoadingPrinters(true);
		void api.system
			.getPrinters()
			.then((rows: SystemPrinter[]) => {
				if (!active) {
					return;
				}
				setAvailablePrinters(rows || []);
			})
			.catch(() => {
				if (!active) {
					return;
				}
				setAvailablePrinters([]);
			})
			.finally(() => {
				if (!active) {
					return;
				}
				setIsLoadingPrinters(false);
			});
		return () => {
			active = false;
		};
	}, [api, settingsTab]);

	useEffect(() => {
		if (settingsTab !== "people-catalog" || !isAdmin) {
			return;
		}
		let active = true;
		void Promise.all([api.inventory.categories.getAll(), api.expenses.categories.getAll()])
			.then(([inventoryRows, expenseRows]) => {
				if (!active) {
					return;
				}
				setInventoryCategories(inventoryRows || []);
				setExpenseCategories(expenseRows || []);
			})
			.catch(() => {
				if (!active) {
					return;
				}
				setInventoryCategories([]);
				setExpenseCategories([]);
			});
		return () => {
			active = false;
		};
	}, [api, isAdmin, settingsTab]);

	useEffect(() => {
		if (settingsTab !== "license") {
			return;
		}
		let active = true;
		void api.license
			.getStatus()
			.then((payload: LicenseStatus) => {
				if (!active) {
					return;
				}
				setLicenseStatus(payload || null);
				setLicenseActivationEndpoint(payload?.activationEndpoint || "");
			})
			.catch(() => {
				if (!active) {
					return;
				}
				setLicenseStatus(null);
			});
		return () => {
			active = false;
		};
	}, [api, settingsTab]);

	useEffect(() => {
		const removeStatusListener = api.updates.onUpdateStatus((status) => {
			setUpdateStatus(status);
		});
		const removeProgressListener = api.updates.onUpdateProgress((progress) => {
			setUpdateProgress(progress);
		});
		void refreshUpdateStatus().catch(() => undefined);
		return () => {
			removeStatusListener();
			removeProgressListener();
		};
	}, [api, refreshUpdateStatus]);

	const persistStoreSettings = () => {
		if (!isAdmin) {
			return;
		}
		saveSettings();
		setSettingsBaseline(JSON.stringify(settingsForm));
	};

	const persistOperationalSettings = () => {
		if (!isAdmin) {
			return;
		}
		void runTask(async () => {
			const updated = await api.appConfig.update(toAppConfigUpdatePayload(appConfig));
			const syncedTaxRate = Number(updated?.taxRate ?? appConfig?.taxRate ?? settingsForm.defaultTaxRate);
			if (Number.isFinite(syncedTaxRate)) {
				await api.settings.update({
					defaultTaxRate: Math.max(0, syncedTaxRate),
				});
			}
			setAppConfig(updated);
			useOperationsStore.getState().setAppConfig(updated);
			if (updated?.performanceMode) {
				window.localStorage.setItem("unolite.performanceMode", updated.performanceMode);
				document.documentElement.dataset.performance = updated.performanceMode;
			}
			setAppConfigBaseline(JSON.stringify(updated || {}));
			await refreshBootstrap();
		}, t("settings.posConfigurationSaved"));
	};

	const persistBackupPreferences = () => {
		if (!isAdmin) {
			return;
		}
		void runTask(
			async () => {
				const updated = await api.appConfig.update({
					databaseBackupFolderPath: `${appConfig?.databaseBackupFolderPath || ""}`.trim(),
					databaseAutoBackupOnClose: Boolean(appConfig?.databaseAutoBackupOnClose),
					databaseBackupReminderEnabled: Boolean(appConfig?.databaseBackupReminderEnabled),
					databaseBackupReminderDays: Math.max(1, Math.round(Number(appConfig?.databaseBackupReminderDays || 7)) || 7),
					databaseBackupRetentionDays:
						Number(appConfig?.databaseBackupRetentionDays ?? 7) === 0
							? 0
							: Number(appConfig?.databaseBackupRetentionDays ?? 7),
				});
				setAppConfig(updated);
				useOperationsStore.getState().setAppConfig(updated);
				setAppConfigBaseline(JSON.stringify(updated || {}));
			},
			settingsText("Backup preferences saved.", "تم حفظ إعدادات النسخ الاحتياطي."),
		);
	};

	const saveActiveSection = () => {
		if (activeSettingsTab === "store") {
			persistStoreSettings();
			return;
		}
		if (activeSettingsTab === "operations") {
			persistOperationalSettings();
			return;
		}
		if (activeSettingsTab === "system-data") {
			persistBackupPreferences();
		}
	};

	const settingsTabs: Array<{
		key: SettingsTabKey;
		label: string;
		description: string;
		visible: boolean;
	}> = [
		{
			key: "store",
			label: settingsText("General & Invoices", "عام والفواتير"),
			description: settingsText(
				"Shop identity, language, theme, invoice prefix, and notes.",
				"هوية المحل واللغة والمظهر وبيانات الفاتورة.",
			),
			visible: true,
		},
		{
			key: "operations",
			label: settingsText("POS & Operations", "نقطة البيع والعمليات"),
			description: settingsText(
				"Tax, printers, stock alerts, security, reports, and targets.",
				"الضريبة والطباعة وتنبيهات المخزون والأمان والتقارير.",
			),
			visible: true,
		},
		{
			key: "people-catalog",
			label: settingsText("People & Catalog", "المستخدمون والتصنيفات"),
			description: settingsText(
				"Users, inventory categories, expense categories, technicians, and suppliers.",
				"المستخدمون وتصنيفات المخزون والمصاريف والفنيون والموردون.",
			),
			visible: true,
		},
		{
			key: "system-data",
			label: settingsText("Backup & Database", "النسخ الاحتياطي وقاعدة البيانات"),
			description: settingsText(
				"Database backup, restore, sync folder, reminders, and reset tools.",
				"النسخ والاسترجاع ومجلد المزامنة والتنبيهات وأدوات إعادة الضبط.",
			),
			visible: true,
		},
		{
			key: "updates",
			label: settingsText("Online Updates", "التحديثات"),
			description: settingsText(
				"Stable channel updater with safe backup before install.",
				"تحديثات القناة المستقرة مع نسخة احتياطية آمنة قبل التثبيت.",
			),
			visible: true,
		},
		{
			key: "license",
			label: settingsText("License", "الترخيص"),
			description: settingsText(
				"Activation status, offline challenge, license import, and device binding.",
				"حالة التفعيل والتفعيل غير المتصل واستيراد الترخيص وربط الجهاز.",
			),
			visible: true,
		},
		{
			key: "shortcuts",
			label: settingsText("Keyboard Shortcuts", "اختصارات لوحة المفاتيح"),
			description: settingsText(
				"Quick actions available from the app menu and keyboard.",
				"الإجراءات السريعة المتاحة من قائمة البرنامج ولوحة المفاتيح.",
			),
			visible: true,
		},
	];

	const visibleTabs = settingsTabs.filter((tab) => tab.visible);
	const activeSettingsTab = visibleTabs.some((tab) => tab.key === settingsTab)
		? settingsTab
		: (visibleTabs[0]?.key ?? "store");
	const activeSettingsMeta = visibleTabs.find((tab) => tab.key === activeSettingsTab) || visibleTabs[0];
	const settingsDirty = settingsBaseline !== "" && settingsBaseline !== JSON.stringify(settingsForm);
	const appConfigDirty = appConfigBaseline !== "" && appConfigBaseline !== JSON.stringify(appConfig || {});
	const activeSectionHasSave =
		activeSettingsTab === "store" || activeSettingsTab === "operations" || activeSettingsTab === "system-data";
	const activeSectionDirty =
		activeSettingsTab === "store"
			? settingsDirty
			: activeSettingsTab === "operations" || activeSettingsTab === "system-data"
				? appConfigDirty
				: false;
	const peopleCatalogTabs: Array<{
		key: PeopleCatalogTabKey;
		label: string;
		visible: boolean;
	}> = [
		{ key: "users", label: t("users.accounts"), visible: isAdmin },
		{ key: "categories", label: t("settings.categories"), visible: isAdmin },
		{ key: "technicians", label: t("r.technician"), visible: true },
		{ key: "suppliers", label: t("all.suppliers"), visible: true },
	];
	const visiblePeopleCatalogTabs = peopleCatalogTabs.filter((tab) => tab.visible);
	const activePeopleCatalogTab = visiblePeopleCatalogTabs.some((tab) => tab.key === peopleCatalogTab)
		? peopleCatalogTab
		: (visiblePeopleCatalogTabs[0]?.key ?? "technicians");
	const licenseStateLabel =
		licenseStatus?.state === "ACTIVE" ? (
			<span className="rounded-lg bg-green-500 px-3 py-0 text-sm! text-white">{t("license.state.active")}</span>
		) : licenseStatus?.state === "TRIAL" ? (
			<span className="rounded-full bg-yellow-500 px-2 py-1 text-sm! text-white">{t("license.state.trial")}</span>
		) : licenseStatus?.state === "GRACE" ? (
			<span className="rounded-full bg-yellow-500 px-2 py-1 text-sm! text-white">{t("license.state.gracePeriod")}</span>
		) : licenseStatus?.state === "EXPIRED" ? (
			<span className="rounded-full bg-red-500 px-2 py-1 text-sm! text-white">{t("license.state.expired")}</span>
		) : licenseStatus?.state === "INVALID" ? (
			<span className="rounded-full bg-red-500 px-2 py-1 text-sm! text-white">{t("license.state.invalid")}</span>
		) : licenseStatus?.state === "UNCONFIGURED" ? (
			<span className="rounded-full bg-red-500 px-2 py-1 text-sm! text-white">{t("license.state.unconfigured")}</span>
		) : (
			<span className="rounded-full bg-red-500 px-2 py-1 text-sm! text-white">{t("license.state.unlicensed")}</span>
		);
	const translatedLicenseReason = licenseStatus?.reasonKey ? t(licenseStatus.reasonKey) : "";
	const licenseReason = !licenseStatus?.reasonKey
		? "-"
		: translatedLicenseReason && translatedLicenseReason !== licenseStatus?.reasonKey
			? translatedLicenseReason
			: licenseStatus?.reasonKey === "validation.licenseActivationRequired"
				? t("license.reason.activationRequired")
				: licenseStatus?.reasonKey === "validation.licenseMachineMismatch"
					? t("license.reason.machineMismatch")
					: licenseStatus?.reasonKey === "validation.licenseExpired"
						? t("license.reason.expired")
						: licenseStatus?.reasonKey === "validation.licensePublicKeyMissing"
							? t("license.reason.publicKeyMissing")
							: licenseStatus?.reasonKey === "validation.licenseClockRollback"
								? t("license.reason.clockRollback")
								: licenseStatus?.reasonKey === "validation.licenseOfflineCheckInRequired"
									? t("license.reason.offlineCheckInRequired")
									: licenseStatus?.reasonKey === "validation.licenseTrialExpired"
										? t("license.reason.trialExpired")
										: t("license.reason.validationFailed");
	const localText = (en: string, ar: string) => (uiLanguage === "ar" ? ar : en);
	const updatePercent =
		updateProgress?.percent == null ? null : Math.max(0, Math.min(100, Math.round(updateProgress.percent)));
	const updateStateLabel = updateStatus
		? {
				idle: settingsText("Idle", "جاهز"),
				checking: settingsText("Checking", "جار الفحص"),
				available: settingsText("Update available", "يوجد تحديث"),
				"not-available": settingsText("No update available", "لا يوجد تحديث"),
				downloading: settingsText("Downloading", "جار التنزيل"),
				downloaded: settingsText("Downloaded", "تم التنزيل"),
				"backing-up": settingsText("Backing up", "جار النسخ الاحتياطي"),
				"ready-to-install": settingsText("Ready to install", "جاهز للتثبيت"),
				installing: settingsText("Installing", "جار التثبيت"),
				error: settingsText("Error", "خطأ"),
			}[updateStatus.state]
		: settingsText("Loading", "جار التحميل");
	const canCheckUpdates = Boolean(
		updateStatus && updateStatus.state !== "checking" && updateStatus.state !== "downloading",
	);
	const canDownloadUpdate = Boolean(
		isAdmin &&
			updateStatus?.updateAvailable &&
			updateStatus.state !== "downloading" &&
			updateStatus.state !== "checking",
	);
	const canInstallUpdate = Boolean(isAdmin && updateStatus?.state === "downloaded" && updateStatus.downloadedFilePath);
	const updateManifest = updateStatus?.manifest;
	const updateFileSize =
		updateManifest?.fileSize == null
			? settingsText("Not provided", "غير محدد")
			: new Intl.NumberFormat(uiLanguage === "ar" ? "ar-EG" : "en-US", {
					style: "unit",
					unit: "megabyte",
					maximumFractionDigits: 2,
				}).format(updateManifest.fileSize / (1024 * 1024));
	const updatePublishedAt = updateManifest?.publishedAt
		? new Date(updateManifest.publishedAt).toLocaleString(uiLanguage === "ar" ? "ar-EG" : "en-US")
		: settingsText("Not provided", "غير محدد");
	return (
		<div className="app-page-fill settings-readable settings-erp flex min-h-0 flex-1 animate-page flex-col">
			<div className="settings-erp-shell">
				<div className="settings-erp-topbar">
					<div className={isArabic ? "text-right" : "text-left"}>
						<h2>{settingsText("Settings", "الإعدادات")}</h2>
						<p>
							{settingsText(
								"System configuration for daily POS, repairs, inventory, and data operations.",
								"إعدادات النظام اليومية لنقطة البيع والصيانة والمخزون والبيانات.",
							)}
						</p>
					</div>
					<div className="settings-erp-actions">
						{activeSectionDirty ? (
							<span className="settings-dirty-indicator">{settingsText("Unsaved changes", "تغييرات غير محفوظة")}</span>
						) : (
							<span className="settings-clean-indicator">{settingsText("Saved", "محفوظ")}</span>
						)}
						<button
							type="button"
							disabled={!isAdmin || !activeSectionHasSave}
							onClick={saveActiveSection}
							className="settings-primary-action"
						>
							<Save className="size-4" />
							{t("settings.saveSettings")}
						</button>
					</div>
				</div>
				<div className="settings-erp-body">
					<aside className="settings-erp-sidebar">
						<div className="settings-erp-nav">
							{visibleTabs.map((tab) => (
								<button
									key={tab.key}
									type="button"
									onClick={() => setSettingsTab(tab.key)}
									className={cx(
										"settings-erp-nav-item",
										uiLanguage === "ar" ? "text-right" : "text-left",
										activeSettingsTab === tab.key && "is-active",
									)}
								>
									<span>{tab.label}</span>
									<small>{tab.description}</small>
								</button>
							))}
						</div>
					</aside>
					<section className="settings-erp-content">
						{/* <p className="text-sm ">
						{settingsText(
							"Purchase Orders moved to the main menu for faster daily work.",
							"تم نقل أوامر الشراء إلى القائمة الرئيسية لتسهيل العمل اليومي.",
						)}
					</p> */}

						<div className="settings-section-heading">
							<h3>{activeSettingsMeta?.label}</h3>
							<p>{activeSettingsMeta?.description}</p>
						</div>

						<div className="settings-erp-panel min-h-105">
							{activeSettingsTab === "store" ? (
								<div className="grid grid-cols-2 gap-4">
									<div className="order-2 space-y-3">
										<p className="text-center font-bold text-main">{t("settings.shopLogo")}</p>
										<div className="flex flex-col items-center justify-center gap-8 pt-10">
											<div className="size-80 max-h-80 rounded-xl border border-[#2a2a35] bg-[#0f0f10] p-2">
												{settingsForm.logoPath ? (
													<img
														src={toFileImageSrc(settingsForm.logoPath) || undefined}
														alt={t("settings.shopLogo")}
														className="max-h-80! rounded-xl"
													/>
												) : (
													<Image className="size-75 stroke-1 text-gray-400" />
												)}
											</div>
											<div className="flex items-center gap-2">
												<button
													type="button"
													disabled={!isAdmin}
													onClick={() =>
														void runTask(async () => {
															const result = await api.settings.pickShopLogo();
															const logoPath = !result?.cancelled && result?.path ? result.path : "";
															if (logoPath) {
																setSettingsForm((prev) => ({
																	...prev,
																	logoPath,
																}));
															}
														})
													}
													className="flex items-center gap-1 rounded border border-[#2a2a35] px-3 py-1 disabled:cursor-not-allowed disabled:opacity-50"
												>
													{settingsForm.logoPath ? t("common.change") : t("common.browse")}
													<ImageUp />
												</button>
												<button
													type="button"
													disabled={!isAdmin || !settingsForm.logoPath}
													onClick={() =>
														setSettingsForm((prev) => ({
															...prev,
															logoPath: "",
														}))
													}
													className="flex items-center gap-1 rounded border border-[#2a2a35] px-3 py-1 disabled:cursor-not-allowed disabled:opacity-50"
												>
													{t("common.remove")}
													<Trash />
												</button>
											</div>
											<input
												value={settingsForm.logoPath}
												onChange={(event) =>
													setSettingsForm((prev) => ({
														...prev,
														logoPath: event.target.value,
													}))
												}
												placeholder={t("settings.shopLogo")}
												className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
												hidden
											/>
										</div>
									</div>
									<div className="space-y-3">
										<h3 className="font-semibold">{t("settings.shopAndInvoiceSettings")}</h3>
										<div className="grid grid-cols-1 gap-2 rounded border border-[#2a2a35] bg-[#0f0f10] p-3 text-xs md:grid-cols-2">
											<label className="settingLabel">
												<p className="text-2xl">{t("settings.language")}</p>
												<select
													value={uiLanguage}
													onChange={(event) => setUiLanguage(event.target.value as "en" | "ar")}
													className="w-full rounded-md border border-[#2a2a35] bg-main-black px-2 py-1"
												>
													<option value="en">{t("lang.en")}</option>
													<option value="ar">{t("lang.ar")}</option>
												</select>
											</label>
											<label className="settingLabel">
												<p className="text-2xl">{t("settings.theme")}</p>
												<select
													value={uiTheme}
													onChange={(event) => setUiTheme(event.target.value as "dark" | "light")}
													className="w-full rounded-md border border-[#2a2a35] bg-main-black px-2 py-1"
												>
													<option value="dark">{t("theme.dark")}</option>
													<option value="light">{t("theme.light")}</option>
												</select>
											</label>
										</div>
										<div className="space-y-2 text-xs">
											<label className="settingLabel">
												<p className="text-2xl">{t("settings.shopName")}</p>
												<input
													value={settingsForm.shopName}
													onChange={(event) =>
														setSettingsForm((prev) => ({
															...prev,
															shopName: event.target.value,
														}))
													}
													placeholder={t("settings.shopName")}
													className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
												/>
											</label>
											<label className="settingLabel">
												<p className="">{t("settings.shopAddress")}</p>
												<input
													value={settingsForm.address}
													onChange={(event) =>
														setSettingsForm((prev) => ({
															...prev,
															address: event.target.value,
														}))
													}
													placeholder={t("customers.address")}
													className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
												/>
											</label>
											<label className="settingLabel">
												<p className="">{t("settings.shopPhone")}</p>
												<input
													value={settingsForm.phone}
													onChange={(event) =>
														setSettingsForm((prev) => ({
															...prev,
															phone: event.target.value,
														}))
													}
													placeholder={t("common.phone")}
													className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
												/>
											</label>
											<label className="settingLabel">
												<p className="">{t("settings.shopEmail")}</p>
												<input
													value={settingsForm.email}
													onChange={(event) =>
														setSettingsForm((prev) => ({
															...prev,
															email: event.target.value,
														}))
													}
													placeholder={t("common.email")}
													className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
												/>
											</label>

											<label className="settingLabel">
												<p className="">{t("settings.invoicePrefix")}</p>
												<input
													value={settingsForm.invoicePrefix}
													onChange={(event) =>
														setSettingsForm((prev) => ({
															...prev,
															invoicePrefix: event.target.value,
														}))
													}
													placeholder={t("settings.invoicePrefix")}
													className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
												/>
											</label>
											<p className="text-[#6b7280] text-[11px]">
												{settingsText(
													"Tax rate is managed from Operations > POS Tax Rate (%).",
													"يتم ضبط نسبة الضريبة من العمليات > معدل ضريبة نقطة البيع (%).",
												)}
											</p>
											<label className="settingLabel">
												<p className="">{t("settings.invoiceNotesTemplate")}</p>
												<textarea
													value={settingsForm.invoiceNotesTemplate}
													onChange={(event) =>
														setSettingsForm((prev) => ({
															...prev,
															invoiceNotesTemplate: event.target.value,
														}))
													}
													placeholder={t("settings.invoiceNotesTemplate")}
													className="h-16 w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
												/>
											</label>
											<button
												type="button"
												onClick={persistStoreSettings}
												disabled={!isAdmin}
												className="rounded-md bg-main px-3 py-1 text-white text-xs disabled:cursor-not-allowed disabled:opacity-50"
											>
												{t("settings.saveSettings")}
											</button>
										</div>
									</div>
								</div>
							) : null}

							{activeSettingsTab === "operations" ? (
								<div className="space-y-3 text-xs">
									<h3 className="font-semibold text-[#f1f1f3] text-sm">{t("settings.posTaxScannerPrinter")}</h3>
									<div className="grid grid-cols-1 gap-2 rounded border border-[#2a2a35] bg-[#0f0f10] p-3 md:grid-cols-2">
										<label className="settingLabel md:col-span-2">
											<p>{settingsText("Performance mode", "وضع أداء الأجهزة")}</p>
											<select
												value={`${appConfig?.performanceMode || "STANDARD"}`}
												onChange={(event) =>
													setAppConfig((prev) => ({ ...(prev || {}), performanceMode: event.target.value }))
												}
												className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
											>
												<option value="STANDARD">{settingsText("Standard", "قياسي")}</option>
												<option value="LOW_RESOURCE">{settingsText("Low-resource device", "الأجهزة الضعيفة")}</option>
											</select>
											<p className="text-[#6b7280] text-[11px]">
												{settingsText(
													"Disables heavy visual effects and charts while keeping all operations available.",
													"يخفف المؤثرات والرسوم الثقيلة مع الحفاظ على كل العمليات.",
												)}
											</p>
										</label>
										<label className="settingLabel">
											<p className="">{t("settings.scannerMode")}</p>
											<select
												value={appConfig?.scannerMode || "HID"}
												onChange={(event) =>
													setAppConfig((prev) => ({
														...(prev || {}),
														scannerMode: event.target.value,
													}))
												}
												className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
											>
												<option value="HID">{t("settings.hidKeyboardScanner")}</option>
												<option value="WEBCAM">{t("settings.webcamScanner")}</option>
											</select>
										</label>
										<label className="settingLabel">
											<p className="">{t("settings.printerMode")}</p>
											<select
												value={appConfig?.printerMode || "STANDARD"}
												onChange={(event) =>
													setAppConfig((prev) => ({
														...(prev || {}),
														printerMode: event.target.value,
													}))
												}
												className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
											>
												<option value="STANDARD">{t("settings.standardPrinter")}</option>
												<option value="THERMAL">{t("settings.thermalPrinter")}</option>
											</select>
										</label>
										<div className="space-y-3 md:col-span-2">
											<p className="">{t("settings.preferredPrinter")}</p>
											<div className="flex gap-2">
												<select
													value={appConfig?.preferredPrinterName || ""}
													onChange={(event) =>
														setAppConfig((prev) => ({
															...(prev || {}),
															preferredPrinterName: event.target.value,
														}))
													}
													className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
												>
													<option value="">{t("settings.autoSelectPrinter")}</option>
													{availablePrinters.map((printer) => (
														<option key={printer.name} value={printer.name}>
															{printer.displayName || printer.name}
														</option>
													))}
												</select>
												<button
													type="button"
													disabled={isLoadingPrinters}
													onClick={() => {
														setIsLoadingPrinters(true);
														void runTask(async () => {
															const rows = await api.system.getPrinters();
															setAvailablePrinters(rows || []);
														}).finally(() => {
															setIsLoadingPrinters(false);
														});
													}}
													className="rounded border border-[#2a2a35] px-3 py-1 disabled:cursor-not-allowed disabled:opacity-50"
												>
													{t("settings.refreshPrinters")}
												</button>
											</div>
											{!isLoadingPrinters && availablePrinters.length === 0 ? (
												<p className="text-[#6b7280] text-[11px]">{t("settings.noPrintersDetected")}</p>
											) : null}
										</div>
										<label className="settingLabel">
											<p className="">{t("settings.thermalPaperSize")}</p>
											<select
												value={appConfig?.thermalPaperSize || "80mm"}
												onChange={(event) =>
													setAppConfig((prev) => ({
														...(prev || {}),
														thermalPaperSize: event.target.value,
													}))
												}
												className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
											>
												<option value="58mm">{t("settings.thermalPaper58mm")}</option>
												<option value="80mm">{t("settings.thermalPaper80mm")}</option>
											</select>
										</label>
										<label className="settingLabel">
											<p className="">{t("settings.currencySymbol")}</p>
											<input
												value={appConfig?.currencySymbol || "E£"}
												onChange={(event) =>
													setAppConfig((prev) => ({
														...(prev || {}),
														currencySymbol: event.target.value,
													}))
												}
												placeholder={t("settings.currencySymbol")}
												className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
											/>
										</label>
										<label className="settingLabel">
											<p className="">{t("settings.currencyCode")}</p>
											<input
												value={appConfig?.currencyCode || "EGP"}
												onChange={(event) =>
													setAppConfig((prev) => ({
														...(prev || {}),
														currencyCode: event.target.value,
													}))
												}
												placeholder={t("settings.currencyCode")}
												className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
											/>
										</label>
										<label className="settingLabel">
											<p className="">{t("settings.taxDefault")}</p>
											<span className="flex items-center gap-2 rounded border border-[#2a2a35] bg-main-black px-2 py-1">
												<input
													type="checkbox"
													checked={Boolean(appConfig?.taxEnabled)}
													onChange={(event) =>
														setAppConfig((prev) => ({
															...(prev || {}),
															taxEnabled: event.target.checked,
														}))
													}
												/>
												{t("settings.enableTaxByDefault")}
											</span>
										</label>
										<label className="settingLabel">
											<p className="">{t("settings.posTaxRatePercent")}</p>
											<input
												type="number"
												step="0.01"
												value={appConfig?.taxRate ?? settingsForm.defaultTaxRate}
												onChange={(event) =>
													setAppConfig((prev) => ({
														...(prev || {}),
														taxRate: event.target.value,
													}))
												}
												placeholder={t("settings.defaultTaxPercent")}
												className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
											/>
										</label>
										<label className="settingLabel">
											<p className="">{t("settings.discountAlertThresholdPercent")}</p>
											<input
												type="number"
												step="0.01"
												value={appConfig?.discountAlertThresholdPercent ?? 20}
												onChange={(event) =>
													setAppConfig((prev) => ({
														...(prev || {}),
														discountAlertThresholdPercent: event.target.value,
													}))
												}
												placeholder={t("settings.suspiciousDiscountThreshold")}
												className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
											/>
										</label>
										<label className="space-y-3 md:col-span-2">
											<p className="">{t("settings.sessionAutoLockEnabled")}</p>
											<span className="flex items-center gap-2 rounded border border-[#2a2a35] bg-main-black px-2 py-1">
												<input
													type="checkbox"
													checked={Boolean(appConfig?.sessionAutoLockEnabled)}
													onChange={(event) =>
														setAppConfig((prev) => ({
															...(prev || {}),
															sessionAutoLockEnabled: event.target.checked,
														}))
													}
												/>
												{t("settings.sessionAutoLockEnabled")}
											</span>
										</label>
										<label className="settingLabel">
											<p className="">{t("settings.sessionAutoLockMinutes")}</p>
											<input
												type="number"
												min={1}
												value={appConfig?.sessionLockMinutes || 10}
												onChange={(event) =>
													setAppConfig((prev) => ({
														...(prev || {}),
														sessionLockMinutes: event.target.value,
													}))
												}
												disabled={!appConfig?.sessionAutoLockEnabled}
												placeholder={t("settings.sessionAutoLockMinutes")}
												className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1 disabled:cursor-not-allowed disabled:opacity-50"
											/>
										</label>
										<label className="space-y-3 md:col-span-2">
											<p className="">{t("settings.cashierInvoiceVisibility")}</p>
											<span className="flex items-center gap-2 rounded border border-[#2a2a35] bg-main-black px-2 py-1">
												<input
													type="checkbox"
													checked={Boolean(appConfig?.cashierOwnInvoicesOnly ?? true)}
													onChange={(event) =>
														setAppConfig((prev) => ({
															...(prev || {}),
															cashierOwnInvoicesOnly: event.target.checked,
														}))
													}
												/>
												{t("settings.cashierOwnInvoicesOnly")}
											</span>
										</label>
										<label className="space-y-3 md:col-span-2">
											<p className="">{t("settings.refundPinConfirmation")}</p>
											<span className="flex items-center gap-2 rounded border border-[#2a2a35] bg-main-black px-2 py-1">
												<input
													type="checkbox"
													checked={Boolean(appConfig?.refundPinConfirmationEnabled ?? true)}
													onChange={(event) =>
														setAppConfig((prev) => ({
															...(prev || {}),
															refundPinConfirmationEnabled: event.target.checked,
														}))
													}
												/>
												{t("settings.requireCurrentUserPinForRefunds")}
											</span>
										</label>
										<label className="settingLabel">
											<span>{t("electronicServices.withdrawalPolicy")}</span>
											<select
												className="settingInput"
												value={appConfig?.electronicWalletWithdrawalPolicy || "NET_AMOUNT"}
												onChange={(event) =>
													setAppConfig((prev) => ({
														...(prev || {}),
														electronicWalletWithdrawalPolicy: event.target.value,
													}))
												}
											>
												<option value="NET_AMOUNT">{t("electronicServices.withdrawalPolicyNet")}</option>
												<option value="FULL_AMOUNT_PLUS_FEE">
													{t("electronicServices.withdrawalPolicyFullPlusFee")}
												</option>
											</select>
										</label>
										<label className="settingLabel">
											<p className="">{t("settings.defaultLowStockThreshold")}</p>
											<input
												type="number"
												value={appConfig?.lowStockDefaultThreshold || 5}
												onChange={(event) =>
													setAppConfig((prev) => ({
														...(prev || {}),
														lowStockDefaultThreshold: event.target.value,
													}))
												}
												placeholder={t("settings.defaultLowStockThreshold")}
												className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
											/>
										</label>
										<label className="space-y-3 md:col-span-2">
											<p className="">{t("settings.autoReportScheduler")}</p>
											<span className="flex items-center gap-2 rounded border border-[#2a2a35] bg-main-black px-2 py-1">
												<input
													type="checkbox"
													checked={Boolean(appConfig?.reportSchedulerEnabled)}
													onChange={(event) =>
														setAppConfig((prev) => ({
															...(prev || {}),
															reportSchedulerEnabled: event.target.checked,
														}))
													}
												/>
												{t("settings.enableAutomaticReportGeneration")}
											</span>
										</label>
										<label className="settingLabel">
											<p className="">{t("settings.generateDailyReport")}</p>
											<span className="flex items-center gap-2 rounded border border-[#2a2a35] bg-main-black px-2 py-1">
												<input
													type="checkbox"
													checked={Boolean(appConfig?.reportSchedulerDaily)}
													onChange={(event) =>
														setAppConfig((prev) => ({
															...(prev || {}),
															reportSchedulerDaily: event.target.checked,
														}))
													}
												/>
												{t("settings.saveDailySummaryPdfAutomatically")}
											</span>
										</label>
										<label className="settingLabel">
											<p className="">{t("settings.generateMonthlyReport")}</p>
											<span className="flex items-center gap-2 rounded border border-[#2a2a35] bg-main-black px-2 py-1">
												<input
													type="checkbox"
													checked={Boolean(appConfig?.reportSchedulerMonthly)}
													onChange={(event) =>
														setAppConfig((prev) => ({
															...(prev || {}),
															reportSchedulerMonthly: event.target.checked,
														}))
													}
												/>
												{t("settings.saveMonthlyPlPdfAutomatically")}
											</span>
										</label>
										<label className="space-y-3 md:col-span-2">
											<p className="">{t("settings.reportOutputFolder")}</p>
											<div className="flex gap-2">
												<input
													value={appConfig?.reportSchedulerPath || ""}
													onChange={(event) =>
														setAppConfig((prev) => ({
															...(prev || {}),
															reportSchedulerPath: event.target.value,
														}))
													}
													placeholder={t("settings.folderPathForGeneratedReports")}
													className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
												/>
												<button
													type="button"
													onClick={() =>
														void runTask(async () => {
															const selected = await api.settings.pickReportFolder();
															if (!selected?.cancelled && selected?.path) {
																setAppConfig((prev) => ({
																	...(prev || {}),
																	reportSchedulerPath: selected.path,
																}));
															}
														})
													}
													className="rounded border border-[#2a2a35] px-3 py-1"
												>
													{t("common.browse")}
												</button>
											</div>
										</label>
										<label className="settingLabel">
											<p className="">{t("settings.purchasingMonthlyBudget")}</p>
											<input
												type="number"
												step="0.01"
												value={appConfig?.purchasingMonthlyBudget ?? 0}
												onChange={(event) =>
													setAppConfig((prev) => ({
														...(prev || {}),
														purchasingMonthlyBudget: event.target.value,
													}))
												}
												placeholder={t("settings.monthlySpendBudgetForPurchaseOrders")}
												className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
											/>
										</label>
										<div className="mt-10 space-y-2 rounded border border-[#2a2a35] bg-white p-3 md:col-span-2 dark:bg-main-black">
											<p className="text-[#f1f1f3]">
												{settingsText("Dashboard status thresholds", "حدود حالة لوحة التحكم")}
											</p>
											<p className="text-base">
												{settingsText(
													"Controls when Dashboard shows Critical/Watch/Healthy for cash, outstanding repairs, and low stock.",
													"تحدد متى تعرض لوحة التحكم حالات حرج/مراقبة/جيد للكاش والصيانة المعلقة ونقص المخزون.",
												)}
											</p>
											<div className="grid grid-cols-1 gap-2 md:grid-cols-2">
												<label className="settingLabel">
													<p className="">{settingsText("Cash critical below", "الكاش حرج إذا أقل من")}</p>
													<input
														type="number"
														step="0.01"
														value={appConfig?.dashboardCashCriticalAmount ?? 0}
														onChange={(event) =>
															setAppConfig((prev) => ({
																...(prev || {}),
																dashboardCashCriticalAmount: event.target.value,
															}))
														}
														className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
													/>
												</label>
												<label className="settingLabel">
													<p className="">{settingsText("Cash warning below", "الكاش مراقبة إذا أقل من")}</p>
													<input
														type="number"
														step="0.01"
														value={appConfig?.dashboardCashWarningAmount ?? 1000}
														onChange={(event) =>
															setAppConfig((prev) => ({
																...(prev || {}),
																dashboardCashWarningAmount: event.target.value,
															}))
														}
														className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
													/>
												</label>
												<label className="settingLabel">
													<p className="">
														{settingsText("Outstanding repair critical at", "الصيانة المعلقة حرج عند")}
													</p>
													<input
														type="number"
														step="0.01"
														min={0}
														value={appConfig?.dashboardOutstandingRepairCriticalAmount ?? 25000}
														onChange={(event) =>
															setAppConfig((prev) => ({
																...(prev || {}),
																dashboardOutstandingRepairCriticalAmount: event.target.value,
															}))
														}
														className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
													/>
												</label>
												<label className="settingLabel">
													<p className="">
														{settingsText("Outstanding repair warning at", "الصيانة المعلقة مراقبة عند")}
													</p>
													<input
														type="number"
														step="0.01"
														min={0}
														value={appConfig?.dashboardOutstandingRepairWarningAmount ?? 10000}
														onChange={(event) =>
															setAppConfig((prev) => ({
																...(prev || {}),
																dashboardOutstandingRepairWarningAmount: event.target.value,
															}))
														}
														className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
													/>
												</label>
												<label className="settingLabel">
													<p className="">{settingsText("Low-stock count critical at", "عدد نقص المخزون حرج عند")}</p>
													<input
														type="number"
														min={0}
														step={1}
														value={appConfig?.dashboardLowStockCountCritical ?? 10}
														onChange={(event) =>
															setAppConfig((prev) => ({
																...(prev || {}),
																dashboardLowStockCountCritical: event.target.value,
															}))
														}
														className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
													/>
												</label>
												<label className="settingLabel">
													<p className="">{settingsText("Low-stock count warning at", "عدد نقص المخزون مراقبة عند")}</p>
													<input
														type="number"
														min={0}
														step={1}
														value={appConfig?.dashboardLowStockCountWarning ?? 5}
														onChange={(event) =>
															setAppConfig((prev) => ({
																...(prev || {}),
																dashboardLowStockCountWarning: event.target.value,
															}))
														}
														className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
													/>
												</label>
												<label className="settingLabel">
													<p className="">
														{settingsText("Low-stock value-at-risk critical at", "قيمة مخاطر نقص المخزون حرج عند")}
													</p>
													<input
														type="number"
														min={0}
														step="0.01"
														value={appConfig?.dashboardLowStockValueCriticalAmount ?? 20000}
														onChange={(event) =>
															setAppConfig((prev) => ({
																...(prev || {}),
																dashboardLowStockValueCriticalAmount: event.target.value,
															}))
														}
														className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
													/>
												</label>
												<label className="settingLabel">
													<p className="">
														{settingsText("Low-stock value-at-risk warning at", "قيمة مخاطر نقص المخزون مراقبة عند")}
													</p>
													<input
														type="number"
														min={0}
														step="0.01"
														value={appConfig?.dashboardLowStockValueWarningAmount ?? 10000}
														onChange={(event) =>
															setAppConfig((prev) => ({
																...(prev || {}),
																dashboardLowStockValueWarningAmount: event.target.value,
															}))
														}
														className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
													/>
												</label>
											</div>
										</div>
										<div className="mt-10 space-y-2 rounded border border-[#2a2a35] bg-white p-3 md:col-span-2 dark:bg-main-black">
											<p className="text-[#f1f1f3]">
												{settingsText("Report thresholds (risk rules)", "حدود التقارير (قواعد المخاطر)")}
											</p>
											<p className="text-base">
												{settingsText(
													"Used by alerts, action queue, and data quality health status.",
													"تُستخدم في التنبيهات وقائمة الإجراءات وحالة جودة البيانات.",
												)}
											</p>
											<div className="grid grid-cols-1 gap-2 md:grid-cols-2">
												<label className="settingLabel">
													<p className="">{settingsText("Cash difference risk amount", "حد مخاطر فرق الكاش")}</p>
													<input
														type="number"
														step="0.01"
														value={appConfig?.reportThresholdCashDifferenceRiskAmount ?? 100}
														onChange={(event) =>
															setAppConfig((prev) => ({
																...(prev || {}),
																reportThresholdCashDifferenceRiskAmount: event.target.value,
															}))
														}
														className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
													/>
												</label>
												<label className="settingLabel">
													<p className="">{settingsText("Expense ratio watch (%)", "حد متابعة نسبة المصروفات (%)")}</p>
													<input
														type="number"
														step="0.01"
														min={0}
														max={100}
														value={appConfig?.reportThresholdExpenseRatioWatchPercent ?? 45}
														onChange={(event) =>
															setAppConfig((prev) => ({
																...(prev || {}),
																reportThresholdExpenseRatioWatchPercent: event.target.value,
															}))
														}
														className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
													/>
												</label>
												<label className="settingLabel">
													<p className="">{settingsText("Expense ratio risk (%)", "حد مخاطر نسبة المصروفات (%)")}</p>
													<input
														type="number"
														step="0.01"
														min={0}
														max={100}
														value={appConfig?.reportThresholdExpenseRatioRiskPercent ?? 60}
														onChange={(event) =>
															setAppConfig((prev) => ({
																...(prev || {}),
																reportThresholdExpenseRatioRiskPercent: event.target.value,
															}))
														}
														className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
													/>
												</label>
												<label className="settingLabel">
													<p className="">{settingsText("Low-stock high-risk count", "عدد خطر المخزون المنخفض")}</p>
													<input
														type="number"
														min={0}
														step={1}
														value={appConfig?.reportThresholdLowStockRiskCount ?? 10}
														onChange={(event) =>
															setAppConfig((prev) => ({
																...(prev || {}),
																reportThresholdLowStockRiskCount: event.target.value,
															}))
														}
														className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
													/>
												</label>
												<label className="settingLabel">
													<p className="">{settingsText("Dead-stock high-risk count", "عدد خطر المخزون الراكد")}</p>
													<input
														type="number"
														min={0}
														step={1}
														value={appConfig?.reportThresholdDeadStockRiskCount ?? 5}
														onChange={(event) =>
															setAppConfig((prev) => ({
																...(prev || {}),
																reportThresholdDeadStockRiskCount: event.target.value,
															}))
														}
														className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
													/>
												</label>
												<label className="settingLabel">
													<p className="">
														{settingsText("Repair backlog count (in progress)", "عدد تراكم الإصلاحات (قيد التنفيذ)")}
													</p>
													<input
														type="number"
														min={0}
														step={1}
														value={appConfig?.reportThresholdRepairBacklogInProgressCount ?? 5}
														onChange={(event) =>
															setAppConfig((prev) => ({
																...(prev || {}),
																reportThresholdRepairBacklogInProgressCount: event.target.value,
															}))
														}
														className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
													/>
												</label>
												<label className="settingLabel">
													<p className="">{settingsText("Data quality watch score", "درجة متابعة جودة البيانات")}</p>
													<input
														type="number"
														min={0}
														max={100}
														step="0.1"
														value={appConfig?.reportThresholdDataQualityWatchScore ?? 85}
														onChange={(event) =>
															setAppConfig((prev) => ({
																...(prev || {}),
																reportThresholdDataQualityWatchScore: event.target.value,
															}))
														}
														className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
													/>
												</label>
												<label className="settingLabel">
													<p className="">{settingsText("Data quality risk score", "درجة مخاطر جودة البيانات")}</p>
													<input
														type="number"
														min={0}
														max={100}
														step="0.1"
														value={appConfig?.reportThresholdDataQualityRiskScore ?? 70}
														onChange={(event) =>
															setAppConfig((prev) => ({
																...(prev || {}),
																reportThresholdDataQualityRiskScore: event.target.value,
															}))
														}
														className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
													/>
												</label>
											</div>
										</div>
										<div className="mt-10 space-y-2 rounded border border-[#2a2a35] bg-white p-3 md:col-span-2 dark:bg-main-black">
											<p className="text-[#f1f1f3]">
												{settingsText("Business targets (Targets vs Actual)", "أهداف النشاط (الهدف مقابل الفعلي)")}
											</p>
											<p className="text-[11px]">
												{settingsText(
													"These values replace benchmark/default targets on the Reports page.",
													"هذه القيم تستبدل الأهداف الافتراضية في صفحة التقارير.",
												)}
											</p>
											<div className="grid grid-cols-1 gap-2 md:grid-cols-2">
												<label className="settingLabel">
													<p className="">{settingsText("Repair completion target (%)", "هدف إكمال الإصلاحات (%)")}</p>
													<input
														type="number"
														min={0}
														max={100}
														step="0.01"
														value={appConfig?.reportTargetRepairCompletionRatePercent ?? 75}
														onChange={(event) =>
															setAppConfig((prev) => ({
																...(prev || {}),
																reportTargetRepairCompletionRatePercent: event.target.value,
															}))
														}
														className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
													/>
												</label>
												<label className="settingLabel">
													<p className="">{settingsText("Net cash flow target", "هدف صافي التدفق النقدي")}</p>
													<input
														type="number"
														step="0.01"
														value={appConfig?.reportTargetNetCashFlowAmount ?? 0}
														onChange={(event) =>
															setAppConfig((prev) => ({
																...(prev || {}),
																reportTargetNetCashFlowAmount: event.target.value,
															}))
														}
														className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
													/>
												</label>
												<label className="settingLabel">
													<p className="">{settingsText("Revenue target", "هدف الإيراد")}</p>
													<input
														type="number"
														min={0}
														step="0.01"
														value={appConfig?.reportTargetRevenueAmount ?? 0}
														onChange={(event) =>
															setAppConfig((prev) => ({
																...(prev || {}),
																reportTargetRevenueAmount: event.target.value,
															}))
														}
														className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
													/>
												</label>
												<label className="settingLabel">
													<p className="">{settingsText("Transactions target", "هدف المعاملات")}</p>
													<input
														type="number"
														min={0}
														step={1}
														value={appConfig?.reportTargetTransactionsCount ?? 0}
														onChange={(event) =>
															setAppConfig((prev) => ({
																...(prev || {}),
																reportTargetTransactionsCount: event.target.value,
															}))
														}
														className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
													/>
												</label>
												<label className="space-y-3 md:col-span-2">
													<p className="">{settingsText("Net profit target", "هدف صافي الربح")}</p>
													<input
														type="number"
														step="0.01"
														value={appConfig?.reportTargetNetProfitAmount ?? 0}
														onChange={(event) =>
															setAppConfig((prev) => ({
																...(prev || {}),
																reportTargetNetProfitAmount: event.target.value,
															}))
														}
														className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
													/>
												</label>
											</div>
										</div>
										<div className="my-6 flex flex-wrap gap-2 md:col-span-2">
											<button
												type="button"
												disabled={!isAdmin}
												onClick={resetReportSettingsToDefaults}
												className="rounded border border-[#2a2a35] bg-white px-3 py-1 text-black disabled:cursor-not-allowed disabled:opacity-50 dark:bg-main-black dark:text-white"
											>
												{settingsText("Reset report defaults", "إعادة ضبط إعدادات التقارير")}
											</button>
											<button
												type="button"
												disabled={!isAdmin}
												onClick={persistOperationalSettings}
												className="rounded bg-main px-3 py-1 text-white disabled:cursor-not-allowed disabled:opacity-50"
											>
												{t("settings.savePosConfiguration")}
											</button>
										</div>
									</div>
								</div>
							) : null}

							{activeSettingsTab === "system-data" ? (
								<div className="space-y-3 text-xs">
									<h3 className="font-semibold text-[#f1f1f3] text-lg">{t("settings.databaseBackup")}</h3>
									<div className="my-10 flex gap-2">
										<button
											type="button"
											disabled={!isAdmin}
											onClick={() =>
												void runTask(async () => {
													const result = await api.settings.backupDatabase();
													if (!result?.cancelled) {
														const latestAppConfig = await api.appConfig.get();
														setAppConfig(latestAppConfig);
													}
												}, t("settings.backupCompleted"))
											}
											className="flex items-center gap-2 rounded-md border border-[#2a2a35] bg-yellow-500/60 px-3 py-1 text-black disabled:cursor-not-allowed disabled:opacity-50 dark:bg-yellow-600 dark:text-white"
										>
											{t("settings.backupDatabase")}
											<Download />
										</button>
										<button
											type="button"
											disabled={!isAdmin}
											onClick={() =>
												void runTask(async () => {
													const result = await api.settings.restoreDatabase();
													if (result && !result.cancelled) {
														const report = result.migrationReport;
														if (report) {
															const addedTables = report.tablesAdded?.length || 0;
															const addedColumns = report.columnsAdded?.length || 0;
															const repaired = report.repairedRecords || 0;
															const warnings = report.warnings?.length || 0;
															window.alert(
																settingsText(
																	`Database updated successfully.\nTables added: ${addedTables}\nColumns added: ${addedColumns}\nRecords repaired: ${repaired}\nWarnings: ${warnings}`,
																	`تم تحديث قاعدة البيانات بنجاح.\nالجداول المضافة: ${addedTables}\nالأعمدة المضافة: ${addedColumns}\nالسجلات التي تم إصلاحها: ${repaired}\nالتحذيرات: ${warnings}`,
																),
															);
														}
														window.location.reload();
													}
												}, t("settings.databaseRestored"))
											}
											className="flex items-center gap-2 rounded-md border border-[#2a2a35] bg-green-400 px-3 py-1 text-white disabled:cursor-not-allowed disabled:opacity-50"
										>
											{t("settings.restoreDatabase")}
											<Upload />
										</button>
									</div>
									{/* <div className="space-y-3 my-10">
									<h3 className="text-lg font-semibold text-[#f1f1f3]">
										{t("settings.changePin")}
									</h3>
									<p className="text-sm!">
										{t("settings.signedInAs")}{" "}
										<span className="text-main text-lg font-bold">
											{currentUser?.username || "-"} (
											{currentUser?.role || t("settings.userRoleFallback")})
										</span>
									</p>
									<div className="flex gap-4">
										<label className="settingLabel space-y-2">
											<p className="text-md!">
												{t("settings.currentPinOptional")}
											</p>
											<input
												type="password"
												value={passwordChangeForm.currentPassword}
												onChange={(event) =>
													setPasswordChangeForm((prev) => ({
														...prev,
														currentPassword: event.target.value,
													}))
												}
												placeholder={t("settings.currentPinOptional")}
												className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
											/>
										</label>
										<label className="settingLabel space-y-2">
											<p className="text-md!">
												{t("settings.newPinOptionalWithDigits")}
											</p>
											<input
												type="password"
												value={passwordChangeForm.nextPassword}
												onChange={(event) =>
													setPasswordChangeForm((prev) => ({
														...prev,
														nextPassword: event.target.value,
													}))
												}
												placeholder={t("settings.newPinOptional")}
												className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
											/>
										</label>
									</div>
									<button
										type="button"
										onClick={changeMyPassword}
										className="rounded-md bg-main px-3 py-1 text-xs text-white"
									>
										{t("settings.updatePin")}
									</button>
								</div> */}
									{!isAdmin ? <p className="">{t("settings.onlyAdminCanBackupRestore")}</p> : null}
									<div className="space-y-2 rounded border border-[#2a2a35] bg-[#0f0f10] p-3">
										<p className="font-semibold text-[#f1f1f3]">
											{settingsText("Google Drive / OneDrive Sync Folder", "مجلد مزامنة Google Drive / OneDrive")}
										</p>
										<p className="">
											{settingsText(
												"Choose a synced desktop folder. Backups saved here will upload online automatically.",
												"اختر مجلد مزامنة على سطح المكتب. أي نسخة احتياطية تُحفظ هنا سيتم رفعها أونلاين تلقائيا.",
											)}
										</p>
										<p className="">
											{settingsText("Last backup:", "آخر نسخة احتياطية:")}{" "}
											<span className="text-[#f1f1f3]">{formatLicenseDate(appConfig?.databaseLastBackupAt)}</span>
										</p>
										<label className="flex items-center gap-2">
											<input
												type="checkbox"
												checked={Boolean(appConfig?.databaseAutoBackupOnClose)}
												onChange={(event) =>
													setAppConfig((prev) => ({
														...(prev || {}),
														databaseAutoBackupOnClose: event.target.checked,
													}))
												}
											/>
											<span>{settingsText("Auto backup when app closes", "نسخ احتياطي تلقائي عند إغلاق التطبيق")}</span>
										</label>
										<label className="flex items-center gap-2">
											<input
												type="checkbox"
												checked={Boolean(appConfig?.databaseBackupReminderEnabled)}
												onChange={(event) =>
													setAppConfig((prev) => ({
														...(prev || {}),
														databaseBackupReminderEnabled: event.target.checked,
													}))
												}
											/>
											<span>{settingsText("Show backup reminder toast", "إظهار تنبيه تذكير النسخ الاحتياطي")}</span>
										</label>
										<label className="settingLabel">
											<p>{settingsText("Remind every (days)", "التذكير كل (أيام)")}</p>
											<input
												type="number"
												min={1}
												value={Number(appConfig?.databaseBackupReminderDays || 7)}
												onChange={(event) =>
													setAppConfig((prev) => ({
														...(prev || {}),
														databaseBackupReminderDays: event.target.value,
													}))
												}
												className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
											/>
										</label>
										<label className="settingLabel">
											<p>{settingsText("Retention Period", "مدة الاحتفاظ")}</p>
											<select
												value={Number(appConfig?.databaseBackupRetentionDays ?? 7)}
												onChange={(event) =>
													setAppConfig((prev) => ({
														...(prev || {}),
														databaseBackupRetentionDays: Number(event.target.value),
													}))
												}
												className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
											>
												<option value={7}>{settingsText("7 days", "7 أيام")}</option>
												<option value={14}>{settingsText("14 days", "14 يوم")}</option>
												<option value={30}>{settingsText("30 days", "30 يوم")}</option>
												<option value={0}>{settingsText("Keep forever", "الاحتفاظ دائماً")}</option>
											</select>
										</label>
										<div className="flex gap-2">
											<input
												value={appConfig?.databaseBackupFolderPath || ""}
												onChange={(event) =>
													setAppConfig((prev) => ({
														...(prev || {}),
														databaseBackupFolderPath: event.target.value,
													}))
												}
												placeholder={settingsText(
													"Example: C:\\Users\\You\\My Drive\\MixAppBackups",
													"مثال: C:\\Users\\You\\My Drive\\MixAppBackups",
												)}
												className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
											/>
											<button
												type="button"
												disabled={!isAdmin}
												onClick={() =>
													void runTask(async () => {
														const selected = await api.settings.pickReportFolder();
														if (!selected?.cancelled && selected?.path) {
															setAppConfig((prev) => ({
																...(prev || {}),
																databaseBackupFolderPath: selected.path,
															}));
														}
													})
												}
												className="flex items-center gap-2 rounded border border-[#2a2a35] px-3 py-1 disabled:cursor-not-allowed disabled:opacity-50"
											>
												{t("common.browse")} <FolderSearch />
											</button>
										</div>
										<div className="my-5 flex flex-wrap gap-2">
											<button
												type="button"
												disabled={!isAdmin}
												onClick={persistBackupPreferences}
												className="flex items-center gap-2 rounded border border-[#2a2a35] bg-main px-3 py-1 text-white disabled:cursor-not-allowed disabled:opacity-50"
											>
												{settingsText("Save Backup Preferences", "حفظ إعدادات النسخ الاحتياطي")}
												<HardDriveDownload />
											</button>
											<button
												type="button"
												disabled={!isAdmin}
												onClick={() =>
													void runTask(
														async () => {
															const folderPath = `${appConfig?.databaseBackupFolderPath || ""}`.trim();
															if (!folderPath) {
																throw new Error("Backup output path is required.");
															}
															await api.settings.backupDatabase({ folderPath });
															const latestAppConfig = await api.appConfig.get();
															setAppConfig(latestAppConfig);
														},
														settingsText(
															"Backup saved to sync folder.",
															"تم حفظ النسخة الاحتياطية داخل مجلد المزامنة.",
														),
													)
												}
												className="flex items-center gap-2 rounded border border-[#2a2a35] bg-green-400 px-3 py-1 text-white disabled:cursor-not-allowed disabled:opacity-50"
											>
												{settingsText("Backup To Sync Folder", "نسخ احتياطي إلى مجلد المزامنة")}
												<HardDriveUpload />
											</button>
										</div>
									</div>

									{/* ── Reset Database (danger zone) ── */}
									<div className="mt-6 space-y-3 rounded border border-red-800/60 bg-[#0f0f10] p-3">
										<div className="flex items-center gap-2">
											<span className="font-semibold text-red-500 text-sm">
												{settingsText("⚠ Reset Database", "⚠ إعادة ضبط قاعدة البيانات")}
											</span>
										</div>
										<p className="text-[#9ca3af] text-[11px]">
											{settingsText(
												"This will permanently erase ALL data and restore the database to factory defaults. This action cannot be undone.",
												"سيؤدي هذا إلى محو جميع البيانات نهائيًا واستعادة قاعدة البيانات إلى الإعدادات الافتراضية. لا يمكن التراجع عن هذا الإجراء.",
											)}
										</p>
										{!isAdmin ? (
											<p className="text-[#9ca3af] text-[11px]">{t("settings.onlyAdminCanBackupRestore")}</p>
										) : (
											<button
												type="button"
												onClick={() => {
													setResetDbPin("");
													setIsResetDbModalOpen(true);
												}}
												className="flex items-center gap-2 rounded-md border border-red-700 bg-red-700/20 px-3 py-1 text-red-400 text-xs transition-colors hover:bg-red-700/40"
											>
												{settingsText("Reset to Factory Defaults", "إعادة الضبط إلى الإعدادات الافتراضية")}
											</button>
										)}
									</div>
								</div>
							) : null}

							{activeSettingsTab === "updates" ? (
								<div className="space-y-5 text-sm">
									<div className="rounded-2xl border border-[#2a2a35] bg-[#0f0f10] p-5 shadow-sm">
										<div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
											<div className={isArabic ? "text-right" : "text-left"}>
												<h3 className="font-semibold text-[#f1f1f3] text-lg">
													{settingsText("Uno Lite System Updates", "تحديثات Uno Lite System")}
												</h3>
											</div>
											<span className="rounded-full border border-main/30 bg-main/10 px-3 py-1 font-semibold text-main text-xs">
												{updateStateLabel}
											</span>
										</div>

										<div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
											<div className="rounded-xl border border-[#2a2a35] bg-white p-3 dark:bg-main-black">
												<p className="text-[#9ca3af] text-xs">{settingsText("Current version", "الإصدار الحالي")}</p>
												<p className="mt-1 font-mono text-[#f1f1f3]">{updateStatus?.currentVersion || "-"}</p>
											</div>
											<div className="rounded-xl border border-[#2a2a35] bg-white p-3 dark:bg-main-black">
												<p className="text-[#9ca3af] text-xs">{settingsText("Latest version", "آخر إصدار")}</p>
												<p className="mt-1 font-mono text-[#f1f1f3]">{updateStatus?.latestVersion || "-"}</p>
											</div>
											<div className="rounded-xl border border-[#2a2a35] bg-white p-3 dark:bg-main-black">
												<p className="text-[#9ca3af] text-xs">{settingsText("Update channel", "قناة التحديث")}</p>
												<p className="mt-1 font-mono text-[#f1f1f3]">{updateStatus?.channel || "stable"}</p>
											</div>
											<div className="rounded-xl border border-[#2a2a35] bg-white p-3 dark:bg-main-black">
												<p className="text-[#9ca3af] text-xs">
													{settingsText("Update server URL", "رابط خادم التحديث")}
												</p>
												<p className="mt-1 break-all font-mono text-[#f1f1f3] text-xs">
													{updateStatus?.updateServerUrl || "-"}
												</p>
											</div>
											<div className="rounded-xl border border-[#2a2a35] bg-white p-3 dark:bg-main-black">
												<p className="text-[#9ca3af] text-xs">
													{settingsText("Current platform", "منصة الجهاز الحالي")}
												</p>
												<p className="mt-1 font-mono text-[#f1f1f3]">{updateStatus?.currentPlatform || "-"}</p>
											</div>
											<div className="rounded-xl border border-[#2a2a35] bg-white p-3 dark:bg-main-black">
												<p className="text-[#9ca3af] text-xs">{settingsText("Published at", "تاريخ النشر")}</p>
												<p className="mt-1 text-[#f1f1f3]">{updatePublishedAt}</p>
											</div>
											<div className="rounded-xl border border-[#2a2a35] bg-white p-3 dark:bg-main-black">
												<p className="text-[#9ca3af] text-xs">
													{settingsText("Minimum supported version", "أقل إصدار مدعوم")}
												</p>
												<p className="mt-1 font-mono text-[#f1f1f3]">{updateManifest?.minSupportedVersion || "-"}</p>
											</div>
											<div className="rounded-xl border border-[#2a2a35] bg-white p-3 dark:bg-main-black">
												<p className="text-[#9ca3af] text-xs">{settingsText("Installer size", "حجم ملف التثبيت")}</p>
												<p className="mt-1 text-[#f1f1f3]">{updateFileSize}</p>
											</div>
										</div>

										{updateManifest ? (
											<div className="mt-4 rounded-xl border border-(--warning)/30 bg-(--warning)/10 p-3">
												<p className="font-bold text-[#9ca3af] text-xs">
													{settingsText("Release notes", "ملاحظات الإصدار")}
												</p>
												{updateManifest.releaseNotesAr ? (
													<div className="mt-2" dir="rtl">
														<p className="text-[#9ca3af] text-xs">العربية</p>
														<p className="mt-1 whitespace-pre-wrap font-bold text-[#f1f1f3]">
															{updateManifest.releaseNotesAr}
														</p>
													</div>
												) : null}
												{updateManifest.releaseNotesEn ? (
													<div className="mt-2" dir="ltr">
														<p className="text-[#9ca3af] text-xs">English</p>
														<p className="mt-1 whitespace-pre-wrap font-bold text-[#f1f1f3]">
															{updateManifest.releaseNotesEn}
														</p>
													</div>
												) : null}
												{!updateManifest.releaseNotesAr && !updateManifest.releaseNotesEn ? (
													<p className="mt-1 whitespace-pre-wrap text-[#f1f1f3]">
														{updateManifest.releaseNotes || "-"}
													</p>
												) : null}
											</div>
										) : null}

										{updateManifest ? (
											<div className="mt-4 space-y-2 rounded-xl border border-(--warning)/30 bg-(--warning)/10 p-3">
												<div className="flex flex-wrap gap-2">
													<span className="rounded-full bg-blue-500/20 px-3 py-1 font-semibold text-blue-500 text-xs dark:text-blue-300">
														{settingsText("Channel", "القناة")}: {updateManifest.channel}
													</span>
													<span
														className={cx(
															"rounded-full px-3 py-1 font-semibold text-xs",
															updateStatus?.updateRequired
																? "bg-red-500/20 text-red-600 dark:text-red-300"
																: "bg-green-500/20 text-green-600 dark:text-green-300",
														)}
													>
														{updateStatus?.updateRequired
															? settingsText("Required update", "تحديث إلزامي")
															: settingsText("Optional update", "تحديث اختياري")}
													</span>
												</div>
												{/* <p className="break-all text-[#9ca3af] text-xs">
													{settingsText("Installer URL", "رابط ملف التثبيت")}: {updateManifest.url}
												</p> */}
												{/* <p className="break-all text-[#9ca3af] text-xs">
													{settingsText("Checked manifest URL", "رابط ملف الفحص المستخدم")}:{" "}
													{updateStatus?.manifestUrl || "-"}
												</p> */}
												<p className="text-[#9ca3af] text-xs">
													{settingsText("Manifest platform", "منصة ملف التحديث")}: {updateManifest.platform}
												</p>
												<p className="break-all text-[#9ca3af] text-xs">
													SHA-256: {updateManifest.sha256 || settingsText("Not provided", "غير محدد")}
												</p>
												<p className="text-[#9ca3af] text-xs">
													{settingsText("Force update", "تحديث إجباري")}:{" "}
													{updateManifest.forceUpdate ? settingsText("Yes", "نعم") : settingsText("No", "لا")}
												</p>
											</div>
										) : null}

										<div className="mt-5 space-y-2">
											<div className="h-3 overflow-hidden rounded-full border border-gray-300 bg-white dark:bg-main-black">
												<div
													className="h-full rounded-full bg-main transition-all"
													style={{ width: `${updatePercent ?? 0}%` }}
												/>
											</div>
											<p className="text-[#9ca3af] text-xs">
												{updatePercent == null
													? settingsText("Progress appears after download starts.", "يظهر التقدم بعد بدء التنزيل.")
													: `${updatePercent}%`}
											</p>
										</div>

										{updateStatus?.error ? (
											<div className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-red-400">
												<p className="font-semibold">{updateStatus.error.message}</p>
												{updateStatus.error.details ? (
													<p className="mt-1 break-all text-xs opacity-80">{updateStatus.error.details}</p>
												) : null}
											</div>
										) : null}

										{updateStatus && !updateStatus.userDataSafe ? (
											<div className="mt-4 rounded-xl border border-yellow-500/50 bg-yellow-500/10 p-3 text-yellow-100">
												<p className="font-semibold">
													{settingsText(
														"User data path needs migration before installing updates.",
														"يجب نقل مسار بيانات المستخدم قبل تثبيت التحديثات.",
													)}
												</p>
												<p className="mt-1 break-all font-mono text-xs">{updateStatus.userDataPath}</p>
											</div>
										) : null}

										<div className="mt-5 flex flex-wrap gap-2">
											<button
												type="button"
												disabled={!canCheckUpdates}
												onClick={checkForUpdates}
												className="flex items-center gap-2 rounded-md border border-[#2a2a35] bg-[#1f2937] px-3 py-2 text-white disabled:cursor-not-allowed disabled:opacity-50"
											>
												<RefreshCw className="size-4" />
												{settingsText("Check", "فحص")}
											</button>
											<button
												type="button"
												disabled={!canDownloadUpdate}
												onClick={downloadUpdate}
												className="flex items-center gap-2 rounded-md border border-[#2a2a35] bg-main px-3 py-2 text-white disabled:cursor-not-allowed disabled:opacity-50"
											>
												<Download className="size-4" />
												{settingsText("Download", "تنزيل")}
											</button>
											<button
												type="button"
												disabled={!canInstallUpdate}
												onClick={installDownloadedUpdate}
												className="flex items-center gap-2 rounded-md border border-green-500/50 bg-green-600 px-3 py-2 text-white disabled:cursor-not-allowed disabled:opacity-50"
											>
												<HardDriveDownload className="size-4" />
												{settingsText("Restart / Install", "إعادة التشغيل / التثبيت")}
											</button>
										</div>

										<p className="mt-4 text-[#9ca3af] text-xs">
											{settingsText(
												"Download and installer execution are main-process only. User data stays outside the installation directory.",
												"التنزيل وتشغيل المثبت من العملية الرئيسية فقط. بيانات المستخدم تبقى خارج مجلد التثبيت.",
											)}
										</p>
									</div>
								</div>
							) : null}

							{/* Reset Database PIN Confirmation Modal */}
							<Modal
								title={settingsText("Confirm Database Reset", "تأكيد إعادة ضبط قاعدة البيانات")}
								open={isResetDbModalOpen}
								onClose={() => {
									setIsResetDbModalOpen(false);
									setResetDbPin("");
								}}
							>
								<div className="space-y-4">
									<p className="font-semibold text-red-400 text-sm">
										{settingsText(
											"⚠ You are about to permanently erase all data. This cannot be undone.",
											"⚠ أنت على وشك محو جميع البيانات بشكل دائم. لا يمكن التراجع عن هذا.",
										)}
									</p>
									<p className="text-[#9ca3af] text-xs">
										{settingsText(
											`Enter your PIN to confirm the reset (signed in as: ${currentUser?.username ?? ""}).`,
											`أدخل رمز PIN للتأكيد (تسجيل الدخول بواسطة: ${currentUser?.username ?? ""}).`,
										)}
									</p>
									<label className="block space-y-1">
										<span className="text-[#9ca3af] text-[11px]">{t("settings.currentPinOptional")}</span>
										<input
											id="reset-db-pin-input"
											type="password"
											inputMode="numeric"
											maxLength={6}
											value={resetDbPin}
											onChange={(e) => setResetDbPin(e.target.value)}
											placeholder="••••"
											className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
										/>
									</label>
									<div className="flex justify-end gap-2">
										<button
											type="button"
											onClick={() => {
												setIsResetDbModalOpen(false);
												setResetDbPin("");
											}}
											className="rounded-md border border-[#2a2a35] px-3 py-1.5 text-xs"
										>
											{settingsText("Cancel", "إلغاء")}
										</button>
										<button
											type="button"
											disabled={!resetDbPin.trim()}
											onClick={() =>
												void runTask(
													async () => {
														await api.settings.resetDatabase(resetDbPin.trim());
														setIsResetDbModalOpen(false);
														setResetDbPin("");
														window.location.reload();
													},
													settingsText("Database reset successfully.", "تمت إعادة ضبط قاعدة البيانات بنجاح."),
												)
											}
											className="rounded-md bg-red-600 px-3 py-1.5 text-white text-xs transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
										>
											{settingsText("Reset Database", "إعادة ضبط قاعدة البيانات")}
										</button>
									</div>
								</div>
							</Modal>
							{/* Clear License PIN Confirmation Modal */}
							<Modal
								title={settingsText("Confirm: Clear License", "تأكيد: مسح الترخيص")}
								open={isClearLicenseModalOpen}
								onClose={() => {
									setIsClearLicenseModalOpen(false);
									setClearLicensePin("");
								}}
							>
								<div className="space-y-4">
									<p className="font-semibold text-red-400 text-sm">
										{settingsText(
											"⚠ The license will be removed from this device and the app will close.",
											"⚠ سيتم إزالة الترخيص من هذا الجهاز وسيُغلق التطبيق.",
										)}
									</p>
									<p className="text-[#9ca3af] text-xs">
										{settingsText(
											`Enter your PIN to confirm (signed in as: ${currentUser?.username ?? ""}).`,
											`أدخل رمز PIN للتأكيد (تسجيل الدخول بواسطة: ${currentUser?.username ?? ""}).`,
										)}
									</p>
									<label className="block space-y-1">
										<span className="text-[#9ca3af] text-[11px]">{t("settings.currentPinOptional")}</span>
										<input
											id="clear-license-pin-input"
											type="password"
											inputMode="numeric"
											maxLength={6}
											value={clearLicensePin}
											onChange={(e) => setClearLicensePin(e.target.value)}
											placeholder="••••"
											className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
										/>
									</label>
									<div className="flex justify-end gap-2">
										<button
											type="button"
											onClick={() => {
												setIsClearLicenseModalOpen(false);
												setClearLicensePin("");
											}}
											className="rounded-md border border-[#2a2a35] px-3 py-1.5 text-xs"
										>
											{settingsText("Cancel", "إلغاء")}
										</button>
										<button
											type="button"
											disabled={!clearLicensePin.trim()}
											onClick={() =>
												void runTask(
													async () => {
														await api.license.clear(clearLicensePin.trim());
														// App will quit automatically (triggered in main process)
													},
													settingsText("License cleared. App is closing…", "تم مسح الترخيص. يتم إغلاق التطبيق…"),
												)
											}
											className="rounded-md bg-red-600 px-3 py-1.5 text-white text-xs transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
										>
											{settingsText("Clear & Close App", "مسح وإغلاق التطبيق")}
										</button>
									</div>
								</div>
							</Modal>

							{activeSettingsTab === "license" ? (
								<div className="space-y-4">
									{licenseStatus?.reasonKey === "validation.licenseClockRollback" && (
										<div className="flex w-full animate-pulse items-center gap-3 rounded-xl border border-red-600/40 bg-red-600/20 p-4 text-red-500">
											<AlertTriangle size={24} className="shrink-0" />
											<div>
												<p className="font-bold">{t("license.reason.clockRollback")}</p>
												<p className="text-sm opacity-90">{t("license.reason.clockRollbackHint")}</p>
											</div>
										</div>
									)}

									<div className="space-y-3 text-xs">
										<div className="space-y-2 rounded border border-[#2a2a35] bg-[#0f0f10] p-3">
											<div className="flex items-center justify-between gap-2">
												<h4 className="font-semibold text-[#f1f1f3] text-lg!">{t("license.statusSummary")}</h4>
												<button
													type="button"
													onClick={() => void runTask(reloadLicenseStatus, t("license.toast.statusRefreshed"))}
													className="flex items-center gap-2 rounded border border-[#2a2a35] bg-yellow-400 px-2 py-1 text-black text-sm!"
												>
													<RefreshCw className="size-4" />
													{t("license.refreshStatus")}
												</button>
											</div>
											{licenseStatus ? (
												<div className="grid grid-cols-1 gap-2 text-[11px] md:grid-cols-2">
													<label className="mb-2 space-y-1 md:col-span-2">
														<p className="text-md!">{t("license.activationCode")}</p>
														<input
															value={licenseActivationCode}
															onChange={(event) => setLicenseActivationCode(event.target.value)}
															placeholder={t("license.activationCodePlaceholder")}
															className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1 text-[11px]"
														/>
													</label>
													<label className="mb-4 space-y-1 md:col-span-2">
														<p className="text-md!">{t("license.activationEndpoint")}</p>
														<input
															value={licenseActivationEndpoint}
															onChange={(event) => setLicenseActivationEndpoint(event.target.value)}
															placeholder={t("license.activationEndpointPlaceholder")}
															className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1 text-[11px]"
														/>
													</label>
													<div className="mb-8 flex flex-wrap gap-2 md:col-span-2">
														<button
															type="button"
															onClick={activateLicenseOnline}
															className="flex items-center gap-2 rounded border border-[#2a2a35] bg-main px-2 py-1 text-md! text-white"
														>
															{t("license.activateOnline")}
															<GlobeIcon className="size-5" />
														</button>
														<button
															type="button"
															onClick={saveLicenseChallenge}
															className="flex items-center gap-2 rounded border border-[#2a2a35] bg-red-500 px-2 py-1 text-md! text-white"
														>
															{t("license.saveOfflineChallenge")}
															<GlobeOff className="size-5" />
														</button>
														<button
															type="button"
															onClick={importLicenseFile}
															className="flex items-center gap-2 rounded border border-[#2a2a35] bg-green-500 px-2 py-1 text-md! text-white"
														>
															{t("license.importLicenseFile")}
															<Import className="size-5" />
														</button>
													</div>
													<p className="">
														{t("common.status")}: <span className="text-[#f1f1f3]">{licenseStateLabel}</span>
													</p>
													<p className="">
														{t("license.appUsable")}:{" "}
														<span className="text-[#f1f1f3]">
															{licenseStatus.appUsable ? t("license.yes") : t("license.no")}
														</span>
													</p>
													<p className="md:col-span-2">
														{t("license.reasonLabel")}: <span className="text-[#f1f1f3]">{licenseReason}</span>
													</p>
													<p className="">
														{t("license.customer")}:{" "}
														<span className="text-[#f1f1f3]">{licenseStatus.license?.customerName || "-"}</span>
													</p>
													<p className="">
														{t("license.licenseId")}:{" "}
														<span className="font-mono text-[#f1f1f3]">{licenseStatus.license?.licenseId || "-"}</span>
													</p>
													<p className="">
														{t("license.expires")}:{" "}
														<span className="font-bold text-red-700">
															{formatLicenseDate(licenseStatus.license?.expiresAt)}
														</span>
													</p>
													<p className="">
														{t("license.graceEnds")}:{" "}
														<span className="font-bold text-red-700">
															{formatLicenseDate(licenseStatus.graceEndsAt)}
														</span>
													</p>
													<p className="">
														{t("license.daysRemaining")}:{" "}
														<span className="text-[#f1f1f3]">
															{licenseStatus.daysRemaining && licenseStatus.daysRemaining > 0 ? (
																<span className="font-bold text-green-600">{licenseStatus.daysRemaining}</span>
															) : (
																"-"
															)}
														</span>
													</p>
													<p className="md:col-span-2">
														{t("license.features")}:{" "}
														<span className="text-[#f1f1f3]">
															{(licenseStatus.enabledFeatures || []).join(", ") || "-"}
														</span>
													</p>
													<p className="">
														{t("license.machine")}:{" "}
														<span className="text-[#f1f1f3]">{licenseStatus.machineLabel || "-"}</span>
													</p>
													<p className="md:col-span-2">
														{t("license.machineHash")}:{" "}
														<span className="break-all font-mono text-[#f1f1f3]">
															{licenseStatus.machineHash || "-"}
														</span>
													</p>
													<p className="md:col-span-2">
														{t("license.activationEndpointLabel")}:{" "}
														<span className="break-all text-[#f1f1f3]">{licenseStatus.activationEndpoint || "-"}</span>
													</p>
													<p className="md:col-span-2">
														{t("license.checkedAt")}:{" "}
														<span className="text-[#f1f1f3]">{formatLicenseDate(licenseStatus.checkedAt)}</span>
													</p>
												</div>
											) : (
												<p className="">{t("license.notAvailable")}</p>
											)}
										</div>
										{/* ── Clear License (danger zone) ── */}
										{isAdmin ? (
											<div className="mt-4 space-y-3 rounded border border-red-800/60 bg-[#0f0f10] p-3">
												<span className="font-semibold text-red-500 text-sm">
													{settingsText("⚠ Clear License", "⚠ مسح الترخيص")}
												</span>
												<p className="text-[#9ca3af] text-[11px]">
													{settingsText(
														"Remove the installed license from this device. The app will require re-activation. Use this before transferring the license to a new machine.",
														"إزالة الترخيص المثبت من هذا الجهاز. سيطلب التطبيق إعادة التفعيل. استخدم هذا قبل نقل الترخيص إلى جهاز جديد.",
													)}
												</p>
												<button
													type="button"
													onClick={() => {
														setClearLicensePin("");
														setIsClearLicenseModalOpen(true);
													}}
													className="rounded-md border border-red-700 bg-red-700/20 px-3 py-1 text-red-400 text-xs transition-colors hover:bg-red-700/40"
												>
													{settingsText("Delete License", "حذف الترخيص")}
												</button>
											</div>
										) : null}
									</div>
								</div>
							) : null}

							{activeSettingsTab === "shortcuts" ? (
								<div className="overflow-hidden rounded-lg border border-[#2a2a35] bg-[#0f0f10]">
									<table className="w-full text-sm">
										<thead className="bg-main-black text-[#9ca3af]">
											<tr>
												<th className="px-3 py-2 text-start">{settingsText("Action", "الإجراء")}</th>
												<th className="px-3 py-2 text-start">{settingsText("Shortcut", "الاختصار")}</th>
												<th className="px-3 py-2 text-start">{settingsText("Notes", "ملاحظات")}</th>
											</tr>
										</thead>
										<tbody>
											{QUICK_ACTIONS.map((action) => (
												<tr key={action.id} className="border-[#2a2a35] border-t text-[#f1f1f3]">
													<td className="px-3 py-2 font-bold">
														{uiLanguage === "ar" ? action.label.ar : action.label.en}
													</td>
													<td className="px-3 py-2">
														<kbd
															dir="ltr"
															className="ltr! rounded-md border border-[#2a2a35] bg-[#15161a] px-2 py-1 font-black text-md text-white dark:bg-gray-600"
														>
															{formatShortcut(action.accelerator)}
														</kbd>
													</td>
													<td className="px-3 py-2 text-[#9ca3af] text-xs">
														{action.note
															? uiLanguage === "ar"
																? action.note.ar
																: action.note.en
															: settingsText("Available from File > Quick Actions.", "متاح من ملف > إجراءات سريعة.")}
													</td>
												</tr>
											))}
										</tbody>
									</table>
								</div>
							) : null}

							{activeSettingsTab === "people-catalog" ? (
								<div className="settings-subnav">
									{visiblePeopleCatalogTabs.map((tab) => (
										<button
											key={tab.key}
											type="button"
											onClick={() => setPeopleCatalogTab(tab.key)}
											className={cn("settings-subnav-item", activePeopleCatalogTab === tab.key && "is-active")}
										>
											{tab.label}
										</button>
									))}
								</div>
							) : null}

							{activeSettingsTab === "people-catalog" && isAdmin && activePeopleCatalogTab === "users" ? (
								<div className="settings-admin-list">
									<div className="settings-list-toolbar">
										<div>
											<h3>{t("users.accounts")}</h3>
											<p>
												{settingsText(
													"Manage desktop access, roles, and account status.",
													"إدارة الدخول والصلاحيات وحالة حسابات المستخدمين.",
												)}
											</p>
										</div>
										<button
											type="button"
											onClick={() => {
												resetAuthUserDraft();
												setIsUserModalOpen(true);
											}}
											className="settings-toolbar-button"
										>
											<Plus className="size-3.5" />
											{t("settings.createUser")}
										</button>
									</div>

									<div className="settings-table-shell">
										<table className="settings-data-table">
											<thead>
												<tr>
													<th className={isArabic ? "text-right" : "text-left"}>{settingsText("Name", "الاسم")}</th>
													<th className={isArabic ? "text-right" : "text-left"}>{t("auth.username")}</th>
													<th className={isArabic ? "text-right" : "text-left"}>{t("settings.role")}</th>
													<th className={isArabic ? "text-right" : "text-left"}>{t("common.status")}</th>
													<th>{settingsText("Actions", "الإجراءات")}</th>
												</tr>
											</thead>
											<tbody>
												{authUsers.map((user: AuthUser) => (
													<tr key={user.id}>
														<td className="settings-strong-cell">{user.displayName || user.username}</td>
														<td>{user.username}</td>
														<td>
															<span className="settings-role-badge">{user.role}</span>
														</td>
														<td>
															{user.isActive ? (
																<span className="settings-status-badge is-active">{t("settings.active")}</span>
															) : (
																<span className="settings-status-badge is-inactive">{t("settings.inactive")}</span>
															)}
														</td>
														<td>
															<div className="settings-row-actions">
																<button
																	type="button"
																	title={t("common.edit")}
																	onClick={() => {
																		beginEditAuthUser(user);
																		setIsUserModalOpen(true);
																	}}
																	className="settings-icon-button"
																>
																	<Edit className="size-4" />
																</button>
																<button
																	type="button"
																	onClick={() => toggleUserActivation(user)}
																	className="settings-text-button"
																>
																	{user.isActive ? t("settings.disable") : t("settings.enable")}
																</button>
																<button
																	type="button"
																	title={t("common.delete")}
																	onClick={() => {
																		if (!window.confirm(`${t("settings.deleteUserConfirm")} "${user.username}"?`))
																			return;
																		deleteUserAccount(user);
																	}}
																	className="settings-icon-button is-danger"
																>
																	<Trash2 className="size-4" />
																</button>
															</div>
														</td>
													</tr>
												))}
											</tbody>
										</table>
									</div>

									<Modal
										title={editingAuthUserId ? t("settings.updateUser") : t("settings.createUser")}
										open={isUserModalOpen}
										onClose={() => {
											setIsUserModalOpen(false);
											resetAuthUserDraft();
										}}
									>
										<div className="grid grid-cols-1 gap-3">
											<label className="space-y-1">
												<span className="text-[#9ca3af] text-[11px]">{t("auth.username")}</span>
												<input
													value={authUserForm.username}
													onChange={(e) =>
														setAuthUserForm((p) => ({
															...p,
															username: e.target.value,
														}))
													}
													placeholder={t("auth.username")}
													className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
												/>
											</label>
											<label className="space-y-1">
												<span className="text-[#9ca3af] text-[11px]">{t("settings.displayName")}</span>
												<input
													value={authUserForm.displayName}
													onChange={(e) =>
														setAuthUserForm((p) => ({
															...p,
															displayName: e.target.value,
														}))
													}
													placeholder={t("settings.displayName")}
													className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
												/>
											</label>
											<label className="space-y-1">
												<span className="text-[#9ca3af] text-[11px]">
													{t("settings.pinOptionalWithDigits")}
													{editingAuthUserId ? ` - ${t("settings.leaveBlankToKeepCurrentPin")}` : ""}
												</span>
												<input
													type="password"
													value={authUserForm.password}
													onChange={(e) =>
														setAuthUserForm((p) => ({
															...p,
															password: e.target.value,
														}))
													}
													placeholder={t("settings.pinOptional")}
													disabled={clearAuthUserPinOnSave}
													className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
												/>
											</label>
											{editingAuthUserId ? (
												<label className="inline-flex items-center gap-2 text-sm">
													<input
														type="checkbox"
														checked={clearAuthUserPinOnSave}
														onChange={(e) => setClearAuthUserPinOnSave(e.target.checked)}
														className="h-3.5 w-3.5"
													/>
													<span>{t("settings.clearCurrentPinSetEmpty")}</span>
												</label>
											) : null}
											<label className="space-y-1">
												<span className="text-[#9ca3af] text-[11px]">{t("settings.role")}</span>
												<select
													value={authUserForm.role}
													onChange={(e) =>
														setAuthUserForm((p) => ({
															...p,
															role: isUserRole(e.target.value) ? e.target.value : p.role,
														}))
													}
													className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
												>
													<option value="ADMIN">{t("settings.adminRole")}</option>
													<option value="CASHIER">{t("settings.cashierRole")}</option>
													<option value="TECHNICIAN">{t("settings.technicianRole")}</option>
												</select>
											</label>
											<button
												type="button"
												onClick={() => {
													submitAuthUser();
													setIsUserModalOpen(false);
												}}
												className="rounded-md bg-main px-3 py-2 font-medium text-sm text-white"
											>
												{editingAuthUserId ? t("settings.updateUser") : t("settings.createUser")}
											</button>
										</div>
									</Modal>
								</div>
							) : null}

							{activeSettingsTab === "people-catalog" && isAdmin && activePeopleCatalogTab === "categories" ? (
								<div className="settings-admin-list">
									<div className="settings-list-toolbar">
										<div>
											<h3>{t("settings.inventoryCategories")}</h3>
											<p>
												{settingsText(
													"Organize stock groups and expense categories from one compact registry.",
													"تنظيم مجموعات المخزون وتصنيفات المصاريف من سجل واحد.",
												)}
											</p>
										</div>
										<button
											type="button"
											onClick={() => {
												resetInventoryCategoryDraft();
												setIsCategoryModalOpen(true);
											}}
											className="settings-toolbar-button"
										>
											<Plus className="size-3.5" />
											{t("settings.addCategory")}
										</button>
									</div>

									<Modal
										title={editingInventoryCategoryId ? t("settings.updateCategory") : t("settings.addCategory")}
										open={isCategoryModalOpen}
										onClose={() => {
											setIsCategoryModalOpen(false);
											resetInventoryCategoryDraft();
										}}
									>
										<div className="grid grid-cols-1 gap-3">
											<label className="space-y-1">
												<span className="text-[#9ca3af] text-[11px]">{t("settings.categoryName")}</span>
												<input
													value={inventoryCategoryDraftName}
													onChange={(e) => setInventoryCategoryDraftName(e.target.value)}
													placeholder={t("settings.categoryNameExample")}
													className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
												/>
											</label>
											<button
												type="button"
												onClick={() => {
													submitInventoryCategory();
													setIsCategoryModalOpen(false);
												}}
												className="rounded-md bg-main px-3 py-2 font-medium text-sm text-white"
											>
												{editingInventoryCategoryId ? t("settings.updateCategory") : t("settings.addCategory")}
											</button>
										</div>
									</Modal>
									<div className="settings-table-shell">
										<table className="settings-data-table">
											<thead>
												<tr>
													<th className={isArabic ? "text-right" : "text-left"}>{t("settings.categoryName")}</th>
													<th className={isArabic ? "text-right" : "text-left"}>
														{settingsText("Linked items", "الأصناف المرتبطة")}
													</th>
													<th>{settingsText("Actions", "الإجراءات")}</th>
												</tr>
											</thead>
											<tbody>
												{inventoryCategories.map((category) => (
													<tr key={category.id}>
														<td className="settings-strong-cell">{category.name}</td>
														<td>
															<span className="settings-count-badge">
																{category.itemCount}{" "}
																{category.itemCount < 1 ? t("settings.item") : t("settings.itemsSuffix")}
															</span>
														</td>
														<td>
															<div className="settings-row-actions">
																<button
																	type="button"
																	title={t("common.edit")}
																	onClick={() => beginEditInventoryCategory(category)}
																	className="settings-icon-button"
																>
																	<Edit className="size-4" />
																</button>
																<button
																	type="button"
																	title={t("common.delete")}
																	onClick={() => removeInventoryCategory(category)}
																	className="settings-icon-button is-danger"
																>
																	<Trash2 className="size-4" />
																</button>
															</div>
														</td>
													</tr>
												))}
											</tbody>
										</table>
									</div>
									<p className="settings-help-text">{t("settings.cannotDeleteCategoryWithProducts")}</p>
									<div className="settings-list-toolbar mt-8">
										<div>
											<h3>
												{localText("expenses", "تصنيفات")} {localText("categories", "المصاريف")}
											</h3>
										</div>
										<button
											type="button"
											onClick={() => {
												resetExpenseCategoryDraft();
												setIsExpenseCategoryModalOpen(true);
											}}
											className="settings-toolbar-button"
										>
											<Plus className="size-3.5" />
											{t("settings.addCategory")}
										</button>
									</div>

									<Modal
										title={editingExpenseCategoryId ? t("settings.updateCategory") : t("settings.addCategory")}
										open={isExpenseCategoryModalOpen}
										onClose={() => {
											setIsExpenseCategoryModalOpen(false);
											resetExpenseCategoryDraft();
										}}
									>
										<div className="grid grid-cols-1 gap-3">
											<label className="space-y-1">
												<span className="text-[#9ca3af] text-[11px]">
													{localText("expense category", "فئة المصاريف")}
												</span>
												<input
													value={expenseCategoryDraftName}
													onChange={(e) => setExpenseCategoryDraftName(e.target.value)}
													placeholder={localText("rent expense", "مصاريف كذا")}
													className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
												/>
											</label>
											<button
												type="button"
												onClick={() => {
													submitExpenseCategory();
													setIsExpenseCategoryModalOpen(false);
												}}
												className="rounded-md bg-main px-3 py-2 font-medium text-sm text-white"
											>
												{editingExpenseCategoryId ? t("settings.updateCategory") : t("settings.addCategory")}
											</button>
										</div>
									</Modal>
									<div className="settings-table-shell">
										<table className="settings-data-table">
											<thead>
												<tr>
													<th className={isArabic ? "text-right" : "text-left"}>
														{localText("expense category", "فئة المصاريف")}
													</th>
													<th className={isArabic ? "text-right" : "text-left"}>
														{settingsText("Linked expenses", "المصاريف المرتبطة")}
													</th>
													<th>{settingsText("Actions", "الإجراءات")}</th>
												</tr>
											</thead>
											<tbody>
												{expenseCategories.map((category) => (
													<tr key={category.id}>
														<td className="settings-strong-cell">{category.name}</td>
														<td>
															<span className="settings-count-badge">
																{category.expenseCount}{" "}
																{category.expenseCount === 1
																	? localText("expense", "مصاريف")
																	: localText("expenses", "مصاريف")}
															</span>
														</td>
														<td>
															<div className="settings-row-actions">
																<button
																	type="button"
																	title={t("common.edit")}
																	onClick={() => beginEditExpenseCategory(category)}
																	className="settings-icon-button"
																>
																	<Edit className="size-4" />
																</button>
																<button
																	type="button"
																	title={t("common.delete")}
																	onClick={() => removeExpenseCategory(category)}
																	className="settings-icon-button is-danger"
																>
																	<Trash2 className="size-4" />
																</button>
															</div>
														</td>
													</tr>
												))}
											</tbody>
										</table>
									</div>
								</div>
							) : null}

							{activeSettingsTab === "people-catalog" && activePeopleCatalogTab === "technicians" ? (
								<div className="settings-admin-list">
									<div className="settings-list-toolbar">
										<div>
											<h3>{t("r.technician")}</h3>
											<p>
												{settingsText(
													"Technicians used in repair assignment and service tracking.",
													"الفنيون المستخدمون في إسناد الصيانة ومتابعة الخدمة.",
												)}
											</p>
										</div>
										<button
											type="button"
											disabled={!isAdmin}
											onClick={() => setIsTechnicianModalOpen(true)}
											className="settings-toolbar-button"
										>
											<Plus className="size-3.5" />
											{t("common.add")}
										</button>
									</div>
									<div className="settings-table-shell">
										<table className="settings-data-table">
											<thead>
												<tr>
													<th className={isArabic ? "text-right" : "text-left"}>{settingsText("Name", "الاسم")}</th>
													<th className={isArabic ? "text-right" : "text-left"}>
														{settingsText("Specialty", "التخصص")}
													</th>
													<th className={isArabic ? "text-right" : "text-left"}>{t("common.phone")}</th>
													<th>{settingsText("Actions", "الإجراءات")}</th>
												</tr>
											</thead>
											<tbody>
												{technicians.rows.map((technician: Technician) => (
													<tr key={technician.id}>
														<td className="settings-strong-cell">{technician.name}</td>
														<td>{technician.specialty || "-"}</td>
														<td>{technician.phone || "-"}</td>
														<td>
															<div className="settings-row-actions">
																<button
																	type="button"
																	disabled={!isAdmin}
																	title={t("common.edit")}
																	onClick={() => {
																		setTechnicianForm({
																			name: technician.name ?? "",
																			phone: technician.phone ?? "",
																			specialty: technician.specialty ?? "",
																		});
																		setEditingTechnicianId(technician.id);
																		setIsTechnicianModalOpen(true);
																	}}
																	className="settings-icon-button"
																>
																	<Edit className="size-4" />
																</button>
																<button
																	type="button"
																	disabled={!isAdmin}
																	title={t("common.delete")}
																	onClick={() => {
																		if (!window.confirm(t("settings.deleteThisTechnicianConfirm"))) {
																			return;
																		}
																		void runTask(async () => {
																			await api.technicians.delete(technician.id);
																			await loadSettingsLists();
																		}, t("settings.technicianDeleted"));
																	}}
																	className="settings-icon-button is-danger"
																>
																	<Trash2 className="size-4" />
																</button>
															</div>
														</td>
													</tr>
												))}
											</tbody>
										</table>
									</div>
								</div>
							) : null}

							{activeSettingsTab === "people-catalog" && activePeopleCatalogTab === "suppliers" ? (
								<div className="settings-admin-list">
									<div className="settings-list-toolbar">
										<div>
											<h3>{t("all.suppliers")}</h3>
											<p>
												{settingsText(
													"Supplier records for purchasing and inventory workflows.",
													"سجلات الموردين المستخدمة في المشتريات والمخزون.",
												)}
											</p>
										</div>
										<button
											type="button"
											disabled={!isAdmin}
											onClick={() => setIsSupplierModalOpen(true)}
											className="settings-toolbar-button"
										>
											<Plus className="size-3.5" />
											{t("common.add")}
										</button>
									</div>
									<div className="settings-table-shell">
										<table className="settings-data-table">
											<thead>
												<tr>
													<th className={isArabic ? "text-right" : "text-left"}>
														{settingsText("Supplier", "المورد")}
													</th>
													<th className={isArabic ? "text-right" : "text-left"}>
														{settingsText("Contact", "مسؤول التواصل")}
													</th>
													<th className={isArabic ? "text-right" : "text-left"}>{t("common.phone")}</th>
													<th>{settingsText("Actions", "الإجراءات")}</th>
												</tr>
											</thead>
											<tbody>
												{suppliers.rows.map((supplier: Supplier) => (
													<tr key={supplier.id}>
														<td className="settings-strong-cell">{supplier.name}</td>
														<td>{supplier.contactPerson || "-"}</td>
														<td>{supplier.phone || "-"}</td>
														<td>
															<div className="settings-row-actions">
																<button
																	type="button"
																	disabled={!isAdmin}
																	title={t("common.edit")}
																	onClick={() => {
																		setSupplierForm({
																			name: supplier.name ?? "",
																			phone: supplier.phone ?? "",
																			contactPerson: supplier.contactPerson ?? "",
																			email: supplier.email ?? "",
																			address: supplier.address ?? "",
																		});
																		setEditingSupplierId(supplier.id);
																		setIsSupplierModalOpen(true);
																	}}
																	className="settings-icon-button"
																>
																	<Edit className="size-4" />
																</button>
																<button
																	type="button"
																	disabled={!isAdmin}
																	title={t("common.delete")}
																	onClick={() => {
																		if (!window.confirm(t("settings.deleteThisSupplierConfirm"))) {
																			return;
																		}
																		void runTask(async () => {
																			await api.suppliers.delete(supplier.id);
																			await loadSettingsLists();
																		}, t("settings.supplierDeleted"));
																	}}
																	className="settings-icon-button is-danger"
																>
																	<Trash2 className="size-4" />
																</button>
															</div>
														</td>
													</tr>
												))}
											</tbody>
										</table>
									</div>
								</div>
							) : null}
						</div>
					</section>
				</div>
			</div>
		</div>
	);
}

export default memo(SettingsPage);
