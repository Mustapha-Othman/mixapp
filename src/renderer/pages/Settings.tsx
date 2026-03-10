import { memo, useEffect, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import type {
	ApiListResult,
	AppConfig,
	InventoryCategoryOption,
	PurchaseOrder,
} from "../../types/database";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useAuthStore } from "../stores/authStore";
import { useFormsStore } from "../stores/formsStore";
import { useOperationsStore } from "../stores/operationsStore";
import { useUiStore } from "../stores/uiStore";

const cx = (...classes: Array<string | false | null | undefined>) =>
	classes.filter(Boolean).join(" ");

const isValidOptionalPin = (value: string) => {
	const pin = `${value ?? ""}`.trim();
	return pin.length === 0 || /^\d{4,6}$/.test(pin);
};

type SettingsTabKey =
	| "shop"
	| "backup"
	| "password"
	| "users"
	| "categories"
	| "technicians"
	| "suppliers"
	| "operations"
	| "purchase-orders";

function SettingsPage() {
	const {
		uiLanguage,
		setUiLanguage,
		uiTheme,
		setUiTheme,
		setIsTechnicianModalOpen,
		setIsSupplierModalOpen,
	} = useUiStore(
		useShallow((state) => ({
			uiLanguage: state.uiLanguage,
			setUiLanguage: state.setUiLanguage,
			uiTheme: state.uiTheme,
			setUiTheme: state.setUiTheme,
			setIsTechnicianModalOpen: state.setIsTechnicianModalOpen,
			setIsSupplierModalOpen: state.setIsSupplierModalOpen,
		})),
	);
	const { settingsForm, setSettingsForm } = useFormsStore(
		useShallow((state) => ({
			settingsForm: state.settingsForm,
			setSettingsForm: state.setSettingsForm,
		})),
	);
	const {
		passwordChangeForm,
		setPasswordChangeForm,
		authUsers,
		setAuthUsers,
		authUserForm,
		setAuthUserForm,
	} = useAuthStore(
		useShallow((state) => ({
			passwordChangeForm: state.passwordChangeForm,
			setPasswordChangeForm: state.setPasswordChangeForm,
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
		t,
		saveSettings,
		runTask,
		api,
		addToast,
		loadSettingsLists,
		loadInventory,
		refreshBootstrap,
		isAdmin,
		currentUser,
		changeMyPassword,
		toggleUserActivation,
		deleteUserAccount,
	} = useAppActionsStore(
		useShallow((state) => ({
			t: state.actions.t,
			saveSettings: state.actions.saveSettings,
			runTask: state.actions.runTask,
			api: state.actions.api,
			addToast: state.actions.addToast,
			loadSettingsLists: state.actions.loadSettingsLists,
			loadInventory: state.actions.loadInventory,
			refreshBootstrap: state.actions.refreshBootstrap,
			isAdmin: state.actions.isAdmin,
			currentUser: state.actions.currentUser,
			changeMyPassword: state.actions.changeMyPassword,
			toggleUserActivation: state.actions.toggleUserActivation,
			deleteUserAccount: state.actions.deleteUserAccount,
		})),
	);

	const [settingsTab, setSettingsTab] = useState<SettingsTabKey>("shop");
	const [appConfig, setAppConfig] = useState<AppConfig | null>(null);
	const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
	const [purchaseOrderSupplierId, setPurchaseOrderSupplierId] = useState("");
	const [purchaseOrderItemsInput, setPurchaseOrderItemsInput] = useState("");
	const [purchaseOrderNotes, setPurchaseOrderNotes] = useState("");
	const [editingAuthUserId, setEditingAuthUserId] = useState<number | null>(null);
	const [clearAuthUserPinOnSave, setClearAuthUserPinOnSave] = useState(false);
	const [inventoryCategories, setInventoryCategories] = useState<
		InventoryCategoryOption[]
	>([]);
	const [inventoryCategoryDraftName, setInventoryCategoryDraftName] = useState("");
	const [editingInventoryCategoryId, setEditingInventoryCategoryId] = useState<
		number | null
	>(null);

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

	const reloadInventoryCategories = async () => {
		if (!isAdmin) {
			setInventoryCategories([]);
			return;
		}
		const rows = await api.inventory.categories.getAll();
		setInventoryCategories(rows || []);
	};

	const submitAuthUser = () => {
		void runTask(async () => {
			if (!isAdmin) {
				throw new Error("Only admin users can manage user accounts.");
			}
			const username = authUserForm.username.trim();
			const displayName = authUserForm.displayName.trim();
			const pin = authUserForm.password.trim();
			if (!username) {
				throw new Error("Username is required.");
			}
			if (!isValidOptionalPin(pin)) {
				throw new Error("PIN must be empty or 4-6 digits.");
			}

			if (editingAuthUserId) {
				const updatePayload: any = {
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
		}, editingAuthUserId ? "User updated." : "User account created.");
	};

	const beginEditAuthUser = (user: any) => {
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
		void runTask(async () => {
			if (!isAdmin) {
				throw new Error("Only admin users can manage categories.");
			}
			const name = inventoryCategoryDraftName.trim();
			if (!name) {
				throw new Error("Category name is required.");
			}
			if (editingInventoryCategoryId) {
				await api.inventory.categories.update(editingInventoryCategoryId, { name });
			} else {
				await api.inventory.categories.create({ name });
			}
			resetInventoryCategoryDraft();
			await Promise.all([
				reloadInventoryCategories(),
				refreshBootstrap(),
				loadInventory(),
			]);
		}, editingInventoryCategoryId ? "Category updated." : "Category created.");
	};

	const beginEditInventoryCategory = (category: InventoryCategoryOption) => {
		if (!isAdmin) {
			return;
		}
		setEditingInventoryCategoryId(category.id);
		setInventoryCategoryDraftName(category.name);
	};

	const removeInventoryCategory = (category: InventoryCategoryOption) => {
		if (!isAdmin) {
			return;
		}
		if (!window.confirm(`Delete category "${category.name}"?`)) {
			return;
		}
		void runTask(async () => {
			await api.inventory.categories.delete(category.id);
			if (editingInventoryCategoryId === category.id) {
				resetInventoryCategoryDraft();
			}
			await Promise.all([
				reloadInventoryCategories(),
				refreshBootstrap(),
				loadInventory(),
			]);
		}, "Category deleted.");
	};

	useEffect(() => {
		let active = true;
		void api.appConfig
			.get()
			.then((payload: AppConfig) => {
				if (!active) {
					return;
				}
				setAppConfig(payload);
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
		if (settingsTab !== "purchase-orders") {
			return;
		}
		let active = true;
		void api.purchaseOrders
			.getAll({ page: 1, pageSize: 100 })
			.then((payload: ApiListResult<PurchaseOrder>) => {
				if (!active) {
					return;
				}
				setPurchaseOrders(payload.rows || []);
			})
			.catch(() => {
				if (!active) {
					return;
				}
				setPurchaseOrders([]);
			});
		return () => {
			active = false;
		};
	}, [api, settingsTab]);

	useEffect(() => {
		if (settingsTab !== "categories" || !isAdmin) {
			return;
		}
		let active = true;
		void api.inventory.categories
			.getAll()
			.then((rows: InventoryCategoryOption[]) => {
				if (!active) {
					return;
				}
				setInventoryCategories(rows || []);
			})
			.catch(() => {
				if (!active) {
					return;
				}
				setInventoryCategories([]);
			});
		return () => {
			active = false;
		};
	}, [api, isAdmin, settingsTab]);

	const settingsTabs: Array<{
		key: SettingsTabKey;
		label: string;
		visible: boolean;
	}> = [
		{ key: "shop", label: "Shop & Invoice", visible: true },
		{ key: "operations", label: "POS & Scanner", visible: true },
		{ key: "backup", label: "Database Backup", visible: true },
		{ key: "password", label: "Password", visible: true },
		{ key: "users", label: t("users.accounts"), visible: isAdmin },
		{ key: "categories", label: "Categories", visible: isAdmin },
		{ key: "technicians", label: t("r.technician"), visible: true },
		{ key: "suppliers", label: t("all.suppliers"), visible: true },
		{ key: "purchase-orders", label: "Purchase Orders", visible: true },
	];

	const visibleTabs = settingsTabs.filter((tab) => tab.visible);
	const activeSettingsTab = visibleTabs.some((tab) => tab.key === settingsTab)
		? settingsTab
		: (visibleTabs[0]?.key ?? "shop");

	return (
		<div className="space-y-4 animate-page">
			<div className="flex flex-wrap gap-2">
				{visibleTabs.map((tab) => (
					<button
						key={tab.key}
						type="button"
						onClick={() => setSettingsTab(tab.key)}
						className={cx(
							"rounded-md px-3 py-1 text-xs",
							activeSettingsTab === tab.key
								? "bg-[#6366f1] text-white"
								: "border border-[#2a2a35]",
						)}
					>
						{tab.label}
					</button>
				))}
			</div>

			<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4 min-h-105">
				{activeSettingsTab === "shop" ? (
					<div className="max-w-3xl space-y-3">
						<h3 className="font-semibold text-[#f1f1f3]  text-2xl">
							{t("Shop.Invoice.Settings")}
						</h3>
						<div className="grid grid-cols-1 gap-2 rounded border border-[#2a2a35] bg-[#0f0f10] p-3 text-xs md:grid-cols-2">
							<label className="space-y-1">
								<p className="text-[#9ca3af] text-2xl">
									{t("settings.language")}
								</p>
								<select
									value={uiLanguage}
									onChange={(event) =>
										setUiLanguage(event.target.value as "en" | "ar")
									}
									className="w-full  text-2xl! rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1"
								>
									<option value="en">{t("lang.en")}</option>
									<option value="ar">{t("lang.ar")}</option>
								</select>
							</label>
							<label className="space-y-1">
								<p className="text-[#9ca3af] text-2xl">{t("settings.theme")}</p>
								<select
									value={uiTheme}
									onChange={(event) =>
										setUiTheme(event.target.value as "dark" | "light")
									}
									className="w-full text-2xl! rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1"
								>
									<option value="dark">{t("theme.dark")}</option>
									<option value="light">{t("theme.light")}</option>
								</select>
							</label>
						</div>
						<div className="space-y-2 text-xs">
							<label className="space-y-1">
								<p className="text-[#9ca3af] text-2xl">اسم المحل</p>
								<input
									value={settingsForm.shopName}
									onChange={(event) =>
										setSettingsForm((prev: any) => ({
											...prev,
											shopName: event.target.value,
										}))
									}
									placeholder="Shop name"
									className="w-full text-4xl! rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
								/>
							</label>
							<label className="space-y-1">
								<p className="text-[#9ca3af]">Shop Address</p>
								<input
									value={settingsForm.address}
									onChange={(event) =>
										setSettingsForm((prev: any) => ({
											...prev,
											address: event.target.value,
										}))
									}
									placeholder="Address"
									className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
								/>
							</label>
							<label className="space-y-1">
								<p className="text-[#9ca3af]">Shop Phone</p>
								<input
									value={settingsForm.phone}
									onChange={(event) =>
										setSettingsForm((prev: any) => ({
											...prev,
											phone: event.target.value,
										}))
									}
									placeholder="Phone"
									className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
								/>
							</label>
							<label className="space-y-1">
								<p className="text-[#9ca3af]">Shop Email</p>
								<input
									value={settingsForm.email}
									onChange={(event) =>
										setSettingsForm((prev: any) => ({
											...prev,
											email: event.target.value,
										}))
									}
									placeholder="Email"
									className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
								/>
							</label>
							<div className="grid grid-cols-2 gap-2">
								<label className="space-y-1">
									<p className="text-[#9ca3af]">Default Tax Rate (%)</p>
									<input
										type="number"
										value={settingsForm.defaultTaxRate}
										onChange={(event) =>
											setSettingsForm((prev: any) => ({
												...prev,
												defaultTaxRate: event.target.value,
											}))
										}
										placeholder="Default tax %"
										className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
									/>
								</label>
								<label className="space-y-1">
									<p className="text-[#9ca3af]">Invoice Prefix</p>
									<input
										value={settingsForm.invoicePrefix}
										onChange={(event) =>
											setSettingsForm((prev: any) => ({
												...prev,
												invoicePrefix: event.target.value,
											}))
										}
										placeholder="Invoice prefix"
										className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
									/>
								</label>
							</div>
							<label className="space-y-1">
								<p className="text-[#9ca3af]">Invoice Notes Template</p>
								<textarea
									value={settingsForm.invoiceNotesTemplate}
									onChange={(event) =>
										setSettingsForm((prev: any) => ({
											...prev,
											invoiceNotesTemplate: event.target.value,
										}))
									}
									placeholder="Invoice notes template"
									className="h-16 w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
								/>
							</label>
							<button
								type="button"
								onClick={saveSettings}
								disabled={!isAdmin}
								className="rounded-md bg-[#6366f1] px-3 py-1 text-xs text-white disabled:cursor-not-allowed disabled:opacity-50"
							>
								Save Settings
							</button>
						</div>
					</div>
				) : null}

				{activeSettingsTab === "operations" ? (
					<div className="max-w-3xl space-y-3 text-xs">
						<h3 className="text-sm font-semibold text-[#f1f1f3]">
							POS, Tax, Scanner & Printer
						</h3>
						<div className="grid grid-cols-1 gap-2 rounded border border-[#2a2a35] bg-[#0f0f10] p-3 md:grid-cols-2">
							<label className="space-y-1">
								<p className="text-[#9ca3af]">Scanner Mode</p>
								<select
									value={appConfig?.scannerMode || "HID"}
									onChange={(event) =>
										setAppConfig((prev: any) => ({
											...(prev || {}),
											scannerMode: event.target.value,
										}))
									}
									className="w-full rounded border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1"
								>
									<option value="HID">HID (keyboard scanner)</option>
									<option value="WEBCAM">Webcam scanner</option>
								</select>
							</label>
							<label className="space-y-1">
								<p className="text-[#9ca3af]">Printer Mode</p>
								<select
									value={appConfig?.printerMode || "STANDARD"}
									onChange={(event) =>
										setAppConfig((prev: any) => ({
											...(prev || {}),
											printerMode: event.target.value,
										}))
									}
									className="w-full rounded border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1"
								>
									<option value="STANDARD">Standard printer</option>
									<option value="THERMAL">Thermal printer</option>
								</select>
							</label>
							<label className="space-y-1">
								<p className="text-[#9ca3af]">Thermal Paper Size</p>
								<select
									value={appConfig?.thermalPaperSize || "80mm"}
									onChange={(event) =>
										setAppConfig((prev: any) => ({
											...(prev || {}),
											thermalPaperSize: event.target.value,
										}))
									}
									className="w-full rounded border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1"
								>
									<option value="58mm">58mm</option>
									<option value="80mm">80mm</option>
								</select>
							</label>
							<label className="space-y-1">
								<p className="text-[#9ca3af]">Currency Symbol</p>
								<input
									value={appConfig?.currencySymbol || "E£"}
									onChange={(event) =>
										setAppConfig((prev: any) => ({
											...(prev || {}),
											currencySymbol: event.target.value,
										}))
									}
									placeholder="Currency symbol"
									className="w-full rounded border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1"
								/>
							</label>
							<label className="space-y-1">
								<p className="text-[#9ca3af]">Currency Code</p>
								<input
									value={appConfig?.currencyCode || "EGP"}
									onChange={(event) =>
										setAppConfig((prev: any) => ({
											...(prev || {}),
											currencyCode: event.target.value,
										}))
									}
									placeholder="Currency code"
									className="w-full rounded border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1"
								/>
							</label>
							<label className="space-y-1">
								<p className="text-[#9ca3af]">Tax Default</p>
								<span className="flex items-center gap-2 rounded border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1">
									<input
										type="checkbox"
										checked={Boolean(appConfig?.taxEnabled)}
										onChange={(event) =>
											setAppConfig((prev: any) => ({
												...(prev || {}),
												taxEnabled: event.target.checked,
											}))
										}
									/>
									Enable tax by default
								</span>
							</label>
							<label className="space-y-1">
								<p className="text-[#9ca3af]">POS Tax Rate (%)</p>
								<input
									type="number"
									step="0.01"
									value={appConfig?.taxRate ?? settingsForm.defaultTaxRate}
									onChange={(event) =>
										setAppConfig((prev: any) => ({
											...(prev || {}),
											taxRate: event.target.value,
										}))
									}
									placeholder="Default tax %"
									className="w-full rounded border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1"
								/>
							</label>
							<label className="space-y-1">
								<p className="text-[#9ca3af]">
									Discount Alert Threshold (%)
								</p>
								<input
									type="number"
									step="0.01"
									value={appConfig?.discountAlertThresholdPercent ?? 20}
									onChange={(event) =>
										setAppConfig((prev: any) => ({
											...(prev || {}),
											discountAlertThresholdPercent: event.target.value,
										}))
									}
									placeholder="Suspicious discount threshold"
									className="w-full rounded border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1"
								/>
							</label>
							<label className="space-y-1">
								<p className="text-[#9ca3af]">Session Auto-Lock (minutes)</p>
								<input
									type="number"
									value={appConfig?.sessionLockMinutes || 10}
									onChange={(event) =>
										setAppConfig((prev: any) => ({
											...(prev || {}),
											sessionLockMinutes: event.target.value,
										}))
									}
									placeholder="Session auto-lock (minutes)"
									className="w-full rounded border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1"
								/>
							</label>
							<label className="space-y-1">
								<p className="text-[#9ca3af]">Default Low Stock Threshold</p>
								<input
									type="number"
									value={appConfig?.lowStockDefaultThreshold || 5}
									onChange={(event) =>
										setAppConfig((prev: any) => ({
											...(prev || {}),
											lowStockDefaultThreshold: event.target.value,
										}))
									}
									placeholder="Default low stock threshold"
									className="w-full rounded border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1"
								/>
							</label>
							<label className="space-y-1 md:col-span-2">
								<p className="text-[#9ca3af]">Auto Report Scheduler</p>
								<span className="flex items-center gap-2 rounded border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1">
									<input
										type="checkbox"
										checked={Boolean(appConfig?.reportSchedulerEnabled)}
										onChange={(event) =>
											setAppConfig((prev: any) => ({
												...(prev || {}),
												reportSchedulerEnabled: event.target.checked,
											}))
										}
									/>
									Enable automatic daily/monthly report generation (stub)
								</span>
							</label>
							<label className="space-y-1">
								<p className="text-[#9ca3af]">Generate Daily Report</p>
								<span className="flex items-center gap-2 rounded border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1">
									<input
										type="checkbox"
										checked={Boolean(appConfig?.reportSchedulerDaily)}
										onChange={(event) =>
											setAppConfig((prev: any) => ({
												...(prev || {}),
												reportSchedulerDaily: event.target.checked,
											}))
										}
									/>
									Save Daily Summary PDF automatically
								</span>
							</label>
							<label className="space-y-1">
								<p className="text-[#9ca3af]">Generate Monthly Report</p>
								<span className="flex items-center gap-2 rounded border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1">
									<input
										type="checkbox"
										checked={Boolean(appConfig?.reportSchedulerMonthly)}
										onChange={(event) =>
											setAppConfig((prev: any) => ({
												...(prev || {}),
												reportSchedulerMonthly: event.target.checked,
											}))
										}
									/>
									Save Monthly P&L PDF automatically
								</span>
							</label>
							<label className="space-y-1 md:col-span-2">
								<p className="text-[#9ca3af]">Report Output Folder</p>
								<div className="flex gap-2">
									<input
										value={appConfig?.reportSchedulerPath || ""}
										onChange={(event) =>
											setAppConfig((prev: any) => ({
												...(prev || {}),
												reportSchedulerPath: event.target.value,
											}))
										}
										placeholder="Folder path for generated report files"
										className="w-full rounded border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1"
									/>
									<button
										type="button"
										onClick={() =>
											void runTask(async () => {
												const selected = await api.settings.pickReportFolder();
												if (!selected?.cancelled && selected?.path) {
													setAppConfig((prev: any) => ({
														...(prev || {}),
														reportSchedulerPath: selected.path,
													}));
												}
											})
										}
										className="rounded border border-[#2a2a35] px-3 py-1"
									>
										Browse
									</button>
								</div>
							</label>
							<label className="space-y-1">
								<p className="text-[#9ca3af]">Purchasing Monthly Budget</p>
								<input
									type="number"
									step="0.01"
									value={appConfig?.purchasingMonthlyBudget ?? 0}
									onChange={(event) =>
										setAppConfig((prev: any) => ({
											...(prev || {}),
											purchasingMonthlyBudget: event.target.value,
										}))
									}
									placeholder="Monthly spend budget for purchase orders"
									className="w-full rounded border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1"
								/>
							</label>
							<button
								type="button"
								disabled={!isAdmin}
								onClick={() =>
									void runTask(async () => {
										const updated = await api.appConfig.update(appConfig || {});
										setAppConfig(updated);
										await refreshBootstrap();
									}, "POS configuration saved.")
								}
								className="rounded bg-[#6366f1] px-3 py-1 text-white disabled:cursor-not-allowed disabled:opacity-50"
							>
								Save POS Configuration
							</button>
						</div>
					</div>
				) : null}

				{activeSettingsTab === "backup" ? (
					<div className="max-w-xl space-y-3 text-xs">
						<h3 className="text-sm font-semibold text-[#f1f1f3]">
							Database Backup
						</h3>
						{!isAdmin ? (
							<p className="text-[#9ca3af]">
								Only admin users can run backup and restore.
							</p>
						) : null}
						<div className="space-y-2">
							<button
								type="button"
								disabled={!isAdmin}
								onClick={() =>
									void runTask(
										() => api.settings.backupDatabase().then(() => undefined),
										"Backup completed.",
									)
								}
								className="rounded-md border border-[#2a2a35] px-3 py-1 disabled:cursor-not-allowed disabled:opacity-50"
							>
								Backup Database
							</button>
							<button
								type="button"
								disabled={!isAdmin}
								onClick={() =>
									void runTask(
										() => api.settings.restoreDatabase().then(() => undefined),
										"Database restored.",
									)
								}
								className="rounded-md border border-[#2a2a35] px-3 py-1 disabled:cursor-not-allowed disabled:opacity-50"
							>
								Restore Database
							</button>
							<button
								type="button"
								disabled={!isAdmin}
								onClick={() =>
									void runTask(async () => {
										const data = await api.system.getDatabasePath();
										addToast("info", data.path);
									})
								}
								className="rounded-md border border-[#2a2a35] px-3 py-1 disabled:cursor-not-allowed disabled:opacity-50"
							>
								Show DB Path
							</button>
						</div>
					</div>
				) : null}

				{activeSettingsTab === "password" ? (
					<div className="max-w-xl space-y-3">
						<h3 className="text-sm font-semibold text-[#f1f1f3]">Change PIN</h3>
						<p className="text-xs text-[#9ca3af]">
							Signed in as {currentUser?.username || "-"} (
							{currentUser?.role || "USER"})
						</p>
						<div className="space-y-2 text-xs">
							<label className="space-y-1">
								<p className="text-[#9ca3af]">Current PIN (optional)</p>
								<input
									type="password"
									value={passwordChangeForm.currentPassword}
									onChange={(event) =>
										setPasswordChangeForm((prev: any) => ({
											...prev,
											currentPassword: event.target.value,
										}))
									}
									placeholder="Current PIN (optional)"
									className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
								/>
							</label>
							<label className="space-y-1">
								<p className="text-[#9ca3af]">
									New PIN (optional, 4-6 digits if set)
								</p>
								<input
									type="password"
									value={passwordChangeForm.nextPassword}
									onChange={(event) =>
										setPasswordChangeForm((prev: any) => ({
											...prev,
											nextPassword: event.target.value,
										}))
									}
									placeholder="New PIN (optional)"
									className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
								/>
							</label>
							<button
								type="button"
								onClick={changeMyPassword}
								className="rounded-md bg-[#6366f1] px-3 py-1 text-xs text-white"
							>
								Update PIN
							</button>
						</div>
					</div>
				) : null}

				{activeSettingsTab === "users" && isAdmin ? (
					<div className="space-y-3">
						<h3 className="text-sm font-semibold text-[#f1f1f3]">
							User Accounts
						</h3>
						<div className="grid max-w-xl grid-cols-1 gap-2 rounded border border-[#2a2a35] bg-[#0f0f10] p-3 text-xs">
							<label className="space-y-1">
								<p className="text-[#9ca3af]">Username</p>
								<input
									value={authUserForm.username}
									onChange={(event) =>
										setAuthUserForm((prev: any) => ({
											...prev,
											username: event.target.value,
										}))
									}
									placeholder="Username"
									className="w-full rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1"
								/>
							</label>
							<label className="space-y-1">
								<p className="text-[#9ca3af]">Display Name</p>
								<input
									value={authUserForm.displayName}
									onChange={(event) =>
										setAuthUserForm((prev: any) => ({
											...prev,
											displayName: event.target.value,
										}))
									}
									placeholder="Display name"
									className="w-full rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1"
								/>
							</label>
							<label className="space-y-1">
								<p className="text-[#9ca3af]">
									PIN (optional, 4-6 digits if set)
									{editingAuthUserId ? " - leave blank to keep current PIN" : ""}
								</p>
								<input
									type="password"
									value={authUserForm.password}
									onChange={(event) =>
										setAuthUserForm((prev: any) => ({
											...prev,
											password: event.target.value,
										}))
									}
									placeholder="PIN (optional)"
									disabled={clearAuthUserPinOnSave}
									className="w-full rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1"
								/>
							</label>
							{editingAuthUserId ? (
								<label className="inline-flex items-center gap-2 text-[#9ca3af]">
									<input
										type="checkbox"
										checked={clearAuthUserPinOnSave}
										onChange={(event) =>
											setClearAuthUserPinOnSave(event.target.checked)
										}
										className="h-3.5 w-3.5 rounded border border-[#2a2a35] bg-[#1a1a1f]"
									/>
									<span>Clear current PIN (set empty)</span>
								</label>
							) : null}
							<label className="space-y-1">
								<p className="text-[#9ca3af]">Role</p>
								<select
									value={authUserForm.role}
									onChange={(event) =>
										setAuthUserForm((prev: any) => ({
											...prev,
											role: event.target.value,
										}))
									}
									className="w-full rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1"
								>
									<option value="ADMIN">ADMIN</option>
									<option value="CASHIER">CASHIER</option>
									<option value="TECHNICIAN">TECHNICIAN</option>
								</select>
							</label>
							<div className="flex items-center gap-2">
								<button
									type="button"
									onClick={submitAuthUser}
									className="rounded-md bg-[#22c55e] px-3 py-1 text-xs text-black"
								>
									{editingAuthUserId ? "Update User" : "Create User"}
								</button>
								{editingAuthUserId ? (
									<button
										type="button"
										onClick={resetAuthUserDraft}
										className="rounded-md border border-[#2a2a35] px-3 py-1 text-xs"
									>
										Cancel Edit
									</button>
								) : null}
							</div>
						</div>
						<div className="space-y-1 text-xs">
							{authUsers.map((user: any) => (
								<div
									key={user.id}
									className="flex items-center justify-between rounded border border-[#2a2a35] bg-[#0f0f10] px-3 py-2"
								>
									<div>
										<p className="text-[#f1f1f3]">
											{user.displayName || user.username}
										</p>
										<p className="text-[#9ca3af]">
											{user.username} • {user.role} •{" "}
											{user.isActive ? "active" : "inactive"}
										</p>
									</div>
									<div className="flex gap-2">
										<button
											type="button"
											onClick={() => beginEditAuthUser(user)}
											className="rounded border border-[#2a2a35] px-2 py-1 text-[11px]"
										>
											Edit
										</button>
										<button
											type="button"
											onClick={() => toggleUserActivation(user)}
											className="rounded border border-[#2a2a35] px-2 py-1 text-[11px]"
										>
											{user.isActive ? "Disable" : "Enable"}
										</button>
										<button
											type="button"
											onClick={() => {
												if (
													!window.confirm(`Delete user "${user.username}"?`)
												) {
													return;
												}
												deleteUserAccount(user);
											}}
											className="rounded border border-[#ef4444]/50 px-2 py-1 text-[11px] text-[#ef4444]"
										>
											Delete
										</button>
									</div>
								</div>
							))}
						</div>
					</div>
				) : null}

				{activeSettingsTab === "categories" && isAdmin ? (
					<div className="space-y-3">
						<h3 className="text-sm font-semibold text-[#f1f1f3]">
							Inventory Categories
						</h3>
						<div className="grid max-w-xl grid-cols-1 gap-2 rounded border border-[#2a2a35] bg-[#0f0f10] p-3 text-xs">
							<label className="space-y-1">
								<p className="text-[#9ca3af]">Category Name</p>
								<input
									value={inventoryCategoryDraftName}
									onChange={(event) =>
										setInventoryCategoryDraftName(event.target.value)
									}
									placeholder="e.g. Screen Protectors"
									className="w-full rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1"
								/>
							</label>
							<div className="flex items-center gap-2">
								<button
									type="button"
									onClick={submitInventoryCategory}
									className="rounded-md bg-[#22c55e] px-3 py-1 text-xs text-black"
								>
									{editingInventoryCategoryId ? "Update Category" : "Add Category"}
								</button>
								{editingInventoryCategoryId ? (
									<button
										type="button"
										onClick={resetInventoryCategoryDraft}
										className="rounded-md border border-[#2a2a35] px-3 py-1 text-xs"
									>
										Cancel Edit
									</button>
								) : null}
							</div>
						</div>
						<div className="space-y-1 text-xs">
							{inventoryCategories.map((category) => (
								<div
									key={category.id}
									className="flex items-center justify-between rounded border border-[#2a2a35] bg-[#0f0f10] px-3 py-2"
								>
									<div>
										<p className="text-[#f1f1f3]">{category.name}</p>
										<p className="text-[#9ca3af]">
											{category.itemCount} item
											{category.itemCount === 1 ? "" : "s"}
										</p>
									</div>
									<div className="flex gap-2">
										<button
											type="button"
											onClick={() => beginEditInventoryCategory(category)}
											className="rounded border border-[#2a2a35] px-2 py-1 text-[11px]"
										>
											Edit
										</button>
										<button
											type="button"
											onClick={() => removeInventoryCategory(category)}
											className="rounded border border-[#ef4444]/50 px-2 py-1 text-[11px] text-[#ef4444]"
										>
											Delete
										</button>
									</div>
								</div>
							))}
						</div>
						<p className="text-[11px] text-[#9ca3af]">
							You cannot delete categories that still have products. Reassign items first.
						</p>
					</div>
				) : null}

				{activeSettingsTab === "technicians" ? (
					<div className="space-y-3">
						<div className="flex items-center justify-between">
							<h3 className="text-sm font-semibold text-[#f1f1f3]">
								{t("r.technician")}
							</h3>
							<button
								type="button"
								disabled={!isAdmin}
								onClick={() => setIsTechnicianModalOpen(true)}
								className="rounded border border-[#2a2a35] px-2 py-1 text-xs disabled:cursor-not-allowed disabled:opacity-50"
							>
								Add
							</button>
						</div>
						<div className="space-y-1 text-xs">
							{technicians.rows.map((technician: any) => (
								<div
									key={technician.id}
									className="flex items-center justify-between rounded border border-[#2a2a35] bg-[#0f0f10] px-3 py-2"
								>
									<div>
										<p className="text-[#f1f1f3]">{technician.name}</p>
										<p className="text-[#9ca3af]">{technician.specialty}</p>
									</div>
									<button
										type="button"
										disabled={!isAdmin}
										onClick={() => {
											if (!window.confirm("Delete this technician?")) {
												return;
											}
											void runTask(async () => {
												await api.technicians.delete(technician.id);
												await loadSettingsLists();
											}, "Technician deleted.");
										}}
										className="text-[#ef4444] disabled:cursor-not-allowed disabled:opacity-40"
									>
										Delete
									</button>
								</div>
							))}
						</div>
					</div>
				) : null}

				{activeSettingsTab === "suppliers" ? (
					<div className="space-y-3">
						<div className="flex items-center justify-between">
							<h3 className="text-sm font-semibold text-[#f1f1f3]">
								{t("all.suppliers")}
							</h3>
							<button
								type="button"
								disabled={!isAdmin}
								onClick={() => setIsSupplierModalOpen(true)}
								className="rounded border border-[#2a2a35] px-2 py-1 text-xs disabled:cursor-not-allowed disabled:opacity-50"
							>
								Add
							</button>
						</div>
						<div className="space-y-1 text-xs">
							{suppliers.rows.map((supplier: any) => (
								<div
									key={supplier.id}
									className="flex items-center justify-between rounded border border-[#2a2a35] bg-[#0f0f10] px-3 py-2"
								>
									<div>
										<p className="text-[#f1f1f3]">{supplier.name}</p>
										<p className="text-[#9ca3af]">{supplier.phone}</p>
									</div>
									<button
										type="button"
										disabled={!isAdmin}
										onClick={() => {
											if (!window.confirm("Delete this supplier?")) {
												return;
											}
											void runTask(async () => {
												await api.suppliers.delete(supplier.id);
												await loadSettingsLists();
											}, "Supplier deleted.");
										}}
										className="text-[#ef4444] disabled:cursor-not-allowed disabled:opacity-40"
									>
										Delete
									</button>
								</div>
							))}
						</div>
					</div>
				) : null}

				{activeSettingsTab === "purchase-orders" ? (
					<div className="space-y-3 text-xs">
						<h3 className="text-sm font-semibold text-[#f1f1f3]">
							Purchase Orders
						</h3>
						<div className="grid grid-cols-1 gap-2 rounded border border-[#2a2a35] bg-[#0f0f10] p-3 md:grid-cols-2">
							<label className="space-y-1">
								<p className="text-[#9ca3af]">Supplier</p>
								<select
									value={purchaseOrderSupplierId}
									onChange={(event) =>
										setPurchaseOrderSupplierId(event.target.value)
									}
									className="w-full rounded border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1"
								>
									<option value="">Select supplier</option>
									{suppliers.rows.map((supplier: any) => (
										<option key={supplier.id} value={supplier.id}>
											{supplier.name}
										</option>
									))}
								</select>
							</label>
							<label className="space-y-1">
								<p className="text-[#9ca3af]">PO Notes</p>
								<input
									value={purchaseOrderNotes}
									onChange={(event) =>
										setPurchaseOrderNotes(event.target.value)
									}
									placeholder="Notes"
									className="w-full rounded border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1"
								/>
							</label>
							<label className="space-y-1 md:col-span-2">
								<p className="text-[#9ca3af]">
									PO Items (inventoryItemId,qty,unitCost per line)
								</p>
								<textarea
									value={purchaseOrderItemsInput}
									onChange={(event) =>
										setPurchaseOrderItemsInput(event.target.value)
									}
									placeholder="Items format: inventoryItemId,qty,unitCost (one per line)"
									className="h-24 w-full rounded border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1"
								/>
							</label>
							<button
								type="button"
								disabled={!isAdmin}
								onClick={() =>
									void runTask(async () => {
										const parsedItems = purchaseOrderItemsInput
											.split("\n")
											.map((line) => line.trim())
											.filter(Boolean)
											.map((line) => {
												const [inventoryItemId, quantity, unitCost] =
													line.split(",");
												return {
													inventoryItemId: Number(inventoryItemId),
													quantity: Number(quantity),
													unitCost: Number(unitCost || 0),
												};
											});
										await api.purchaseOrders.create({
											supplierId: Number(purchaseOrderSupplierId),
											items: parsedItems,
											notes: purchaseOrderNotes,
										});
										setPurchaseOrderItemsInput("");
										setPurchaseOrderNotes("");
										const latest = await api.purchaseOrders.getAll({
											page: 1,
											pageSize: 100,
										});
										setPurchaseOrders(latest.rows || []);
									}, "Purchase order created.")
								}
								className="rounded bg-[#22c55e] px-3 py-1 text-black disabled:cursor-not-allowed disabled:opacity-50"
							>
								Create PO
							</button>
						</div>
						<div className="space-y-1">
							{purchaseOrders.map((purchaseOrder) => (
								<div
									key={purchaseOrder.id}
									className="rounded border border-[#2a2a35] bg-[#0f0f10] px-3 py-2"
								>
									<div className="flex items-center justify-between gap-2">
										<div>
											<p className="text-[#f1f1f3]">
												{purchaseOrder.poNumber} • {purchaseOrder.supplierName}
											</p>
											<p className="text-[#9ca3af]">
												{purchaseOrder.status} •{" "}
												{(purchaseOrder.items || []).length} items
											</p>
										</div>
										{purchaseOrder.status !== "RECEIVED" ? (
											<button
												type="button"
												disabled={!isAdmin}
												onClick={() =>
													void runTask(async () => {
														await api.purchaseOrders.receive(purchaseOrder.id);
														const latest = await api.purchaseOrders.getAll({
															page: 1,
															pageSize: 100,
														});
														setPurchaseOrders(latest.rows || []);
														await refreshBootstrap();
													}, "Purchase order received.")
												}
												className="rounded border border-[#2a2a35] px-2 py-1 disabled:cursor-not-allowed disabled:opacity-50"
											>
												Mark Received
											</button>
										) : null}
									</div>
								</div>
							))}
						</div>
					</div>
				) : null}
			</div>
		</div>
	);
}

export default memo(SettingsPage);
