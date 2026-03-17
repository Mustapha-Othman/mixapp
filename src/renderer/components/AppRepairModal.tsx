import { memo, useCallback, useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import type { RepairPriority } from "../../types/database";
import { useLang } from "../hooks/useLang";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useCustomerStore } from "../stores/customerStore";
import { useFormsStore } from "../stores/formsStore";
import { useOperationsStore } from "../stores/operationsStore";
import { useRepairStore } from "../stores/repairStore";
import { useUiStore } from "../stores/uiStore";
import Modal from "./Modal";
import PatternLockInput from "./PatternLockInput";

const INITIAL_QUICK_CUSTOMER_FORM = {
	name: "",
	phone: "",
	whatsappOptIn: false,
	whatsappNumber: "",
	email: "",
	address: "",
};

const INITIAL_REPAIR_FORM = {
	customerId: "",
	deviceBrand: "",
	deviceModel: "",
	deviceColor: "",
	serialNumber: "",
	passwordPin: "",
	issueDescription: "",
	priority: "NORMAL" as RepairPriority,
	deposit: "",
	estimatedCost: "",
	estimatedCompletionDate: "",
	assignedTechnicianId: "",
	internalNotes: "",
};

const KNOWN_DEVICE_BRANDS = [
	"Apple",
	"Samsung",
	"Google Pixel",
	"Xiaomi",
	"Redmi",
	"Poco",
	"Huawei",
	"Honor",
	"Oppo",
	"Realme",
	"Vivo",
	"OnePlus",
	"Nothing",
	"Motorola",
	"Nokia",
	"Sony",
	"ASUS",
	"Lenovo",
	"BlackBerry",
	"HTC",
	"LG",
	"ZTE",
	"TCL",
	"Alcatel",
	"Infinix",
	"TECNO",
	"itel",
	"Meizu",
	"Microsoft Surface",
	"Amazon Fire",
	"HMD",
	"Fairphone",
	"Cat",
	"Razer",
	"Sharp",
	"Panasonic",
	"Philips",
	"Micromax",
	"Lava",
	"Karbonn",
	"Coolpad",
	"Doogee",
	"Ulefone",
	"Oukitel",
	"Blackview",
	"Wiko",
	"Cubot",
	"Gionee",
	"LeEco",
	"Essential",
];

function AppRepairModal() {
	const { t } = useLang();
	const { isRepairModalOpen, setIsRepairModalOpen } = useUiStore(
		useShallow((state) => ({
			isRepairModalOpen: state.isRepairModalOpen,
			setIsRepairModalOpen: state.setIsRepairModalOpen,
		})),
	);

	const {
		repairForm,
		setRepairForm,
		repairErrors,
		setRepairErrors,
		repairCredentialMode,
		setRepairCredentialMode,
		isRepairCustomerMenuOpen,
		setIsRepairCustomerMenuOpen,
		repairCustomerSearch,
		setRepairCustomerSearch,
		isQuickCustomerOpen,
		setIsQuickCustomerOpen,
		quickCustomerForm,
		setQuickCustomerForm,
		quickCustomerErrors,
		setQuickCustomerErrors,
		editingRepairId,
		setEditingRepairId,
	} = useFormsStore(
		useShallow((state) => ({
			repairForm: state.repairForm,
			setRepairForm: state.setRepairForm,
			repairErrors: state.repairErrors,
			setRepairErrors: state.setRepairErrors,
			repairCredentialMode: state.repairCredentialMode,
			setRepairCredentialMode: state.setRepairCredentialMode,
			isRepairCustomerMenuOpen: state.isRepairCustomerMenuOpen,
			setIsRepairCustomerMenuOpen: state.setIsRepairCustomerMenuOpen,
			repairCustomerSearch: state.repairCustomerSearch,
			setRepairCustomerSearch: state.setRepairCustomerSearch,
			isQuickCustomerOpen: state.isQuickCustomerOpen,
			setIsQuickCustomerOpen: state.setIsQuickCustomerOpen,
			quickCustomerForm: state.quickCustomerForm,
			setQuickCustomerForm: state.setQuickCustomerForm,
			quickCustomerErrors: state.quickCustomerErrors,
			setQuickCustomerErrors: state.setQuickCustomerErrors,
			editingRepairId: state.editingRepairId,
			setEditingRepairId: state.setEditingRepairId,
		})),
	);

	const { customers, setSelectedCustomerId, setSelectedCustomer } =
		useCustomerStore(
			useShallow((state) => ({
				customers: state.customers,
				setSelectedCustomerId: state.setSelectedCustomerId,
				setSelectedCustomer: state.setSelectedCustomer,
			})),
		);

	const { technicians, bootstrap } = useOperationsStore(
		useShallow((state) => ({
			technicians: state.technicians,
			bootstrap: state.bootstrap,
		})),
	);

	const { selectedRepairId, setSelectedRepairId } = useRepairStore(
		useShallow((state) => ({
			selectedRepairId: state.selectedRepairId,
			setSelectedRepairId: state.setSelectedRepairId,
		})),
	);

	const {
		runTask,
		api,
		loadCustomers,
		loadRepairs,
		loadRepairDetail,
		loadInvoices,
		refreshBootstrap,
	} = useAppActionsStore(
		useShallow((state) => ({
			runTask: state.actions.runTask,
			api: state.actions.api,
			loadCustomers: state.actions.loadCustomers,
			loadRepairs: state.actions.loadRepairs,
			loadRepairDetail: state.actions.loadRepairDetail,
			loadInvoices: state.actions.loadInvoices,
			refreshBootstrap: state.actions.refreshBootstrap,
		})),
	);

	const closeRepairModal = useCallback(() => {
		setIsRepairModalOpen(false);
		setEditingRepairId(null);
		setRepairErrors({});
		setRepairForm({ ...INITIAL_REPAIR_FORM });
		setRepairCredentialMode("text");
		setIsRepairCustomerMenuOpen(false);
		setRepairCustomerSearch("");
		setIsQuickCustomerOpen(false);
		setQuickCustomerForm({ ...INITIAL_QUICK_CUSTOMER_FORM });
		setQuickCustomerErrors({});
	}, [
		setIsRepairModalOpen,
		setEditingRepairId,
		setRepairErrors,
		setRepairForm,
		setRepairCredentialMode,
		setIsRepairCustomerMenuOpen,
		setRepairCustomerSearch,
		setIsQuickCustomerOpen,
		setQuickCustomerForm,
		setQuickCustomerErrors,
	]);

	const selectedRepairCustomer = useMemo(
		() =>
			customers.rows.find(
				(customer) => `${customer.id}` === repairForm.customerId,
			) || null,
		[customers.rows, repairForm.customerId],
	);

	const filteredRepairCustomers = useMemo(() => {
		const searchTerm = repairCustomerSearch.trim().toLowerCase();
		return customers.rows
			.filter((customer) => {
				if (!searchTerm) {
					return true;
				}
				const haystack = `${customer.name} ${customer.phone}`.toLowerCase();
				return haystack.includes(searchTerm);
			})
			.slice(0, 8);
	}, [customers.rows, repairCustomerSearch]);

	const submitQuickCustomerFromRepair = useCallback(() => {
		const errors: Record<string, string> = {};
		if (!quickCustomerForm.name.trim()) {
			errors.name = t("validation.nameRequired");
		}
		if (!quickCustomerForm.phone.trim()) {
			errors.phone = t("validation.phoneRequired");
		}
		setQuickCustomerErrors(errors);
		if (Object.keys(errors).length > 0) {
			return;
		}

		void runTask(async () => {
			const payload = {
				name: quickCustomerForm.name.trim(),
				phone: quickCustomerForm.phone.trim(),
				email: quickCustomerForm.email.trim(),
				address: quickCustomerForm.address.trim(),
			};
			const created = await api.customers.create(payload);
			setSelectedCustomerId(created.id);
			const detail = await api.customers.getById(created.id);
			setSelectedCustomer(detail);
			setRepairForm((prev) => ({ ...prev, customerId: `${created.id}` }));
			setRepairCustomerSearch("");
			setIsRepairCustomerMenuOpen(false);
			setRepairErrors((prev) => ({ ...prev, customerId: "" }));
			setIsQuickCustomerOpen(false);
			setQuickCustomerForm({ ...INITIAL_QUICK_CUSTOMER_FORM });
			setQuickCustomerErrors({});
			await loadCustomers();
		}, t("repairModal.customerCreatedAndSelected"));
	}, [
		quickCustomerForm,
		t,
		setQuickCustomerErrors,
		runTask,
		api,
		setSelectedCustomerId,
		setSelectedCustomer,
		setRepairForm,
		setRepairCustomerSearch,
		setIsRepairCustomerMenuOpen,
		setRepairErrors,
		setIsQuickCustomerOpen,
		setQuickCustomerForm,
		loadCustomers,
	]);

	const submitRepairForm = useCallback(() => {
		const errors: Record<string, string> = {};
		if (!repairForm.customerId) {
			errors.customerId = t("repairModal.selectCustomer");
		}
		if (!repairForm.deviceBrand.trim()) {
			errors.deviceBrand = t("repairModal.deviceBrandRequired");
		}
		if (!repairForm.deviceModel.trim()) {
			errors.deviceModel = t("repairModal.deviceModelRequired");
		}
		if (!repairForm.deviceColor.trim()) {
			errors.deviceColor = t("repairModal.deviceColorRequired");
		}
		if (!repairForm.issueDescription.trim()) {
			errors.issueDescription = t("repairModal.issueDescriptionRequired");
		}
		setRepairErrors(errors);
		if (Object.keys(errors).length > 0) {
			return;
		}

		void runTask(
			async () => {
				const payload: Record<string, unknown> = {
					...repairForm,
					customerId: Number(repairForm.customerId),
					deposit: Number(repairForm.deposit),
					estimatedCost: Number(repairForm.estimatedCost),
					assignedTechnicianId: repairForm.assignedTechnicianId
						? Number(repairForm.assignedTechnicianId)
						: null,
					estimatedCompletionDate: repairForm.estimatedCompletionDate || null,
				};

				if (!repairForm.passwordPin.trim()) {
					delete payload.passwordPin;
				}

				if (editingRepairId) {
					await api.repairs.update(editingRepairId, payload);
					await Promise.all([
						loadRepairs(),
						selectedRepairId === editingRepairId
							? loadRepairDetail(editingRepairId)
							: Promise.resolve(),
						loadInvoices(),
						refreshBootstrap(),
					]);
				} else {
					const created = await api.repairs.create(payload);
					setSelectedRepairId(created.id);
					await Promise.all([
						loadRepairs(),
						loadRepairDetail(created.id),
						loadInvoices(),
						refreshBootstrap(),
					]);
				}

				closeRepairModal();
			},
			editingRepairId
				? t("repairModal.repairUpdated")
				: t("repairModal.repairTicketCreated"),
		);
	}, [
		repairForm,
		t,
		setRepairErrors,
		runTask,
		editingRepairId,
		api,
		loadRepairs,
		selectedRepairId,
		loadRepairDetail,
		loadInvoices,
		refreshBootstrap,
		setSelectedRepairId,
		closeRepairModal,
	]);

	const repairPriorityOptions = bootstrap?.enums.repairPriority || [];
	const repairPriorityLabel = useCallback(
		(priority: RepairPriority) => {
			switch (priority) {
				case "LOW":
					return t("repairPriority.low");
				case "NORMAL":
					return t("repairPriority.normal");
				case "HIGH":
					return t("repairPriority.high");
				case "URGENT":
					return t("repairPriority.urgent");
				default:
					return t("repairPriority.normal");
			}
		},
		[t],
	);

	return (
		<Modal
			title={
				editingRepairId
					? t("repairModal.editRepair")
					: t("repairModal.newRepair")
			}
			open={isRepairModalOpen}
			onClose={closeRepairModal}
			footer={
				<button
					type="button"
					onClick={submitRepairForm}
					className="md:col-span-2 w-full rounded-md bg-[#6366f1] px-3 py-2 text-sm font-medium text-white"
				>
					{editingRepairId
						? t("repairModal.updateRepair")
						: t("repairModal.createRepair")}
				</button>
			}
		>
			<div className="grid grid-cols-1 gap-2 md:grid-cols-2">
				<div className="md:col-span-2 space-y-2 rounded-lg border border-[#2a2a35] p-2">
					<div className="flex flex-col gap-2 sm:flex-row sm:items-start">
						<div className="relative flex-1">
							<button
								type="button"
								onClick={() => setIsRepairCustomerMenuOpen((prev) => !prev)}
								className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-left text-sm"
							>
								{selectedRepairCustomer
									? `${selectedRepairCustomer.name} (${selectedRepairCustomer.phone})`
									: t("repairModal.selectCustomer")}
							</button>
							{isRepairCustomerMenuOpen ? (
								<div className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 space-y-2 rounded-md border border-[#2a2a35] bg-[#0f0f10] p-2 shadow-lg">
									<label className="flex flex-col gap-1 text-[11px] text-[#9ca3af]">
										<span>{t("repairModal.searchByNameOrPhone")}</span>
										<input
											aria-label={t("repairModal.searchByNameOrPhone")}
											value={repairCustomerSearch}
											onChange={(event) =>
												setRepairCustomerSearch(event.target.value)
											}
											placeholder={t("repairModal.searchByNameOrPhone")}
											className="w-full rounded-md border border-[#2a2a35] bg-[#121218] px-3 py-2 text-sm"
										/>
									</label>
									<div className="max-h-36 overflow-auto rounded-md border border-[#2a2a35] bg-[#121218] p-1">
										{filteredRepairCustomers.length < 1 ? (
											<p className="px-2 py-1 text-xs text-[#6b7280]">
												{t("repairModal.noCustomerMatches")}
											</p>
										) : (
											filteredRepairCustomers.map((customer) => (
												<button
													key={customer.id}
													type="button"
													onClick={() => {
														setRepairForm((prev) => ({
															...prev,
															customerId: `${customer.id}`,
														}));
														setRepairCustomerSearch("");
														setIsRepairCustomerMenuOpen(false);
														setRepairErrors((prev) => ({
															...prev,
															customerId: "",
														}));
													}}
													className={`block w-full rounded px-2 py-1 text-left text-xs ${
														`${customer.id}` === repairForm.customerId
															? "bg-[#1f2937] text-[#f1f1f3]"
															: "text-[#9ca3af] hover:bg-[#1f2937]/50"
													}`}
												>
													{customer.name} ({customer.phone})
												</button>
											))
										)}
									</div>
									<div className="flex justify-between">
										<button
											type="button"
											onClick={() => {
												setRepairForm((prev) => ({
													...prev,
													customerId: "",
												}));
												setRepairCustomerSearch("");
												setIsRepairCustomerMenuOpen(false);
											}}
											disabled={!repairForm.customerId}
											className="rounded border border-[#2a2a35] px-2 py-1 text-[11px] disabled:opacity-50"
										>
											{t("common.clear")}
										</button>
										<button
											type="button"
											onClick={() => {
												setRepairCustomerSearch("");
												setIsRepairCustomerMenuOpen(false);
											}}
											className="rounded border border-[#2a2a35] px-2 py-1 text-[11px]"
										>
											{t("common.close")}
										</button>
									</div>
								</div>
							) : null}
						</div>
						<button
							type="button"
							onClick={() => {
								if (isQuickCustomerOpen) {
									setIsQuickCustomerOpen(false);
									setQuickCustomerForm({ ...INITIAL_QUICK_CUSTOMER_FORM });
									setQuickCustomerErrors({});
									return;
								}
								setIsQuickCustomerOpen(true);
								setQuickCustomerErrors({});
							}}
							className="rounded-md border border-[#2a2a35] px-3 py-2 text-xs sm:w-[170px]"
						>
							{isQuickCustomerOpen
								? t("repairModal.cancelNewCustomer")
								: t("repairModal.addNewCustomer")}
						</button>
					</div>
					{selectedRepairCustomer ? (
						<p className="text-xs text-[#22c55e]">
							{t("repairModal.selectedCustomer")} {selectedRepairCustomer.name}{" "}
							({selectedRepairCustomer.phone})
						</p>
					) : (
						<p className="text-xs text-[#6b7280]">
							{t("repairModal.selectCustomerOrAddNew")}
						</p>
					)}
					{repairErrors.customerId ? (
						<p className="text-xs text-[#ef4444]">{repairErrors.customerId}</p>
					) : null}
					{isQuickCustomerOpen ? (
						<div className="grid grid-cols-1 gap-2 md:grid-cols-2 rounded-md border border-[#2a2a35] bg-[#121218] p-2">
							<label className="flex flex-col gap-1 text-[11px] text-[#9ca3af]">
								<span>{t("repairModal.customerName")}</span>
								<input
									aria-label={t("repairModal.customerName")}
									value={quickCustomerForm.name}
									onChange={(event) =>
										setQuickCustomerForm((prev) => ({
											...prev,
											name: event.target.value,
										}))
									}
									placeholder={t("repairModal.customerName")}
									className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
								/>
							</label>
							<label className="flex flex-col gap-1 text-[11px] text-[#9ca3af]">
								<span>{t("common.phone")}</span>
								<input
									aria-label={t("common.phone")}
									value={quickCustomerForm.phone}
									onChange={(event) =>
										setQuickCustomerForm((prev) => ({
											...prev,
											phone: event.target.value,
										}))
									}
									placeholder={t("common.phone")}
									className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
								/>
							</label>
							{quickCustomerErrors.name ? (
								<p className="text-xs text-[#ef4444]">
									{quickCustomerErrors.name}
								</p>
							) : null}
							{quickCustomerErrors.phone ? (
								<p className="text-xs text-[#ef4444]">
									{quickCustomerErrors.phone}
								</p>
							) : null}
							<label className="flex flex-col gap-1 text-[11px] text-[#9ca3af]">
								<span>{t("repairModal.emailOptional")}</span>
								<input
									aria-label={t("repairModal.emailOptional")}
									value={quickCustomerForm.email}
									onChange={(event) =>
										setQuickCustomerForm((prev) => ({
											...prev,
											email: event.target.value,
										}))
									}
									placeholder={t("repairModal.emailOptional")}
									className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
								/>
							</label>
							<label className="flex flex-col gap-1 text-[11px] text-[#9ca3af]">
								<span>{t("repairModal.addressOptional")}</span>
								<textarea
									aria-label={t("repairModal.addressOptional")}
									value={quickCustomerForm.address}
									onChange={(event) =>
										setQuickCustomerForm((prev) => ({
											...prev,
											address: event.target.value,
										}))
									}
									placeholder={t("repairModal.addressOptional")}
									className="h-10 rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
								/>
							</label>
							<button
								type="button"
								onClick={submitQuickCustomerFromRepair}
								className="md:col-span-2 rounded-md bg-[#22c55e] px-3 py-2 text-sm font-medium text-black"
							>
								{t("repairModal.saveAndUseThisCustomer")}
							</button>
						</div>
					) : null}
				</div>
				<label className="flex flex-col gap-1 text-[11px] text-[#9ca3af]">
					<span>{t("repairModal.searchBrandOrTypeCustom")}</span>
					<input
						aria-label={t("repairModal.searchBrandOrTypeCustom")}
						value={repairForm.deviceBrand}
						onChange={(event) =>
							setRepairForm((prev) => ({
								...prev,
								deviceBrand: event.target.value,
							}))
						}
						list="repair-device-brand-options"
						placeholder={t("repairModal.searchBrandOrTypeCustom")}
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
				</label>
				<datalist id="repair-device-brand-options">
					{KNOWN_DEVICE_BRANDS.map((brand) => (
						<option key={brand} value={brand} />
					))}
				</datalist>
				<label className="flex flex-col gap-1 text-[11px] text-[#9ca3af]">
					<span>{t("repairModal.deviceModel")}</span>
					<input
						aria-label={t("repairModal.deviceModel")}
						value={repairForm.deviceModel}
						onChange={(event) =>
							setRepairForm((prev) => ({
								...prev,
								deviceModel: event.target.value,
							}))
						}
						placeholder={t("repairModal.deviceModel")}
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
				</label>
				<label className="flex flex-col gap-1 text-[11px] text-[#9ca3af]">
					<span>{t("repairModal.deviceColor")}</span>
					<input
						aria-label={t("repairModal.deviceColor")}
						value={repairForm.deviceColor}
						onChange={(event) =>
							setRepairForm((prev) => ({
								...prev,
								deviceColor: event.target.value,
							}))
						}
						placeholder={t("repairModal.deviceColor")}
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
				</label>
				<label className="flex flex-col gap-1 text-[11px] text-[#9ca3af]">
					<span>{t("repairModal.serialNumber")}</span>
					<input
						aria-label={t("repairModal.serialNumber")}
						value={repairForm.serialNumber}
						onChange={(event) =>
							setRepairForm((prev) => ({
								...prev,
								serialNumber: event.target.value,
							}))
						}
						placeholder={t("repairModal.serialNumber")}
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
				</label>
				<div className="md:col-span-2 space-y-2 rounded-lg border border-[#2a2a35] p-2">
					<div className="flex items-center justify-between gap-2">
						<p className="text-xs text-[#9ca3af]">
							{t("repairModal.unlockType")}
						</p>
						<div className="flex items-center gap-1">
							<button
								type="button"
								onClick={() => setRepairCredentialMode("text")}
								className={`rounded px-2 py-1 text-[11px] ${
									repairCredentialMode === "text"
										? "bg-[#6366f1] text-white"
										: "border border-[#2a2a35] text-[#9ca3af]"
								}`}
							>
								{t("repairModal.text")}
							</button>
							<button
								type="button"
								onClick={() => setRepairCredentialMode("pattern")}
								className={`rounded px-2 py-1 text-[11px] ${
									repairCredentialMode === "pattern"
										? "bg-[#6366f1] text-white"
										: "border border-[#2a2a35] text-[#9ca3af]"
								}`}
							>
								{t("repairModal.pattern")}
							</button>
						</div>
					</div>
					<div className="space-y-1">
						<p className="text-[11px] text-[#9ca3af]">
							{t("repairModal.pinPassword")}
						</p>
						{repairCredentialMode === "pattern" ? (
							<PatternLockInput
								value={repairForm.passwordPin}
								onChange={(nextPattern) =>
									setRepairForm((prev) => ({
										...prev,
										passwordPin: nextPattern,
									}))
								}
							/>
						) : (
							<input
								aria-label={t("repairModal.pinPassword")}
								value={repairForm.passwordPin}
								onChange={(event) =>
									setRepairForm((prev) => ({
										...prev,
										passwordPin: event.target.value,
									}))
								}
								placeholder={t("repairModal.pinPassword")}
								className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							/>
						)}
					</div>
					<p className="text-[11px] text-[#6b7280]">
						{t("repairModal.patternSavedHint")}
					</p>
				</div>
				<label className="flex flex-col gap-1 text-[11px] text-[#9ca3af]">
					<span>{t("r.priority")}</span>
					<select
						aria-label={t("r.priority")}
						value={repairForm.priority}
						onChange={(event) =>
							setRepairForm((prev) => ({
								...prev,
								priority: event.target.value as RepairPriority,
							}))
						}
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					>
						{repairPriorityOptions.map((priority) => (
							<option key={priority} value={priority}>
								{repairPriorityLabel(priority as RepairPriority)}
							</option>
						))}
					</select>
				</label>
				<label className="flex flex-col gap-1 text-[11px] text-[#9ca3af]">
					<span>{t("repairModal.depositPaidNowOptional")}</span>
					<input
						aria-label={t("repairModal.depositPaidNowOptional")}
						type="number"
						step="0.01"
						value={repairForm.deposit}
						onChange={(event) =>
							setRepairForm((prev) => ({
								...prev,
								deposit: event.target.value,
							}))
						}
						placeholder={t("repairModal.depositPaidNowOptional")}
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
				</label>
				<label className="flex flex-col gap-1 text-[11px] text-[#9ca3af]">
					<span>{t("repairModal.estimatedTotalRepairCost")}</span>
					<input
						aria-label={t("repairModal.estimatedTotalRepairCost")}
						type="number"
						step="0.01"
						value={repairForm.estimatedCost}
						onChange={(event) =>
							setRepairForm((prev) => ({
								...prev,
								estimatedCost: event.target.value,
							}))
						}
						placeholder={t("repairModal.estimatedTotalRepairCost")}
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
				</label>
				<label className="flex flex-col gap-1 text-[11px] text-[#9ca3af]">
					<span>{t("r.est.completion")}</span>
					<input
						aria-label={t("r.est.completion")}
						type="datetime-local"
						value={repairForm.estimatedCompletionDate}
						onChange={(event) =>
							setRepairForm((prev) => ({
								...prev,
								estimatedCompletionDate: event.target.value,
							}))
						}
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
				</label>
				<label className="flex flex-col gap-1 text-[11px] text-[#9ca3af]">
					<span>{t("repairModal.assignTechnician")}</span>
					<select
						aria-label={t("repairModal.assignTechnician")}
						value={repairForm.assignedTechnicianId}
						onChange={(event) =>
							setRepairForm((prev) => ({
								...prev,
								assignedTechnicianId: event.target.value,
							}))
						}
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					>
						<option value="">{t("repairModal.assignTechnician")}</option>
						{technicians.rows.map((tech) => (
							<option key={tech.id} value={tech.id}>
								{tech.name}
							</option>
						))}
					</select>
				</label>
				<label className="md:col-span-2 flex flex-col gap-1 text-[11px] text-[#9ca3af]">
					<span>{t("repairModal.issueDescription")}</span>
					<textarea
						aria-label={t("repairModal.issueDescription")}
						value={repairForm.issueDescription}
						onChange={(event) =>
							setRepairForm((prev) => ({
								...prev,
								issueDescription: event.target.value,
							}))
						}
						placeholder={t("repairModal.issueDescription")}
						className="h-24 rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
				</label>
				{repairErrors.issueDescription ? (
					<p className="text-xs text-[#ef4444]">
						{repairErrors.issueDescription}
					</p>
				) : null}
				<label className="md:col-span-2 flex flex-col gap-1 text-[11px] text-[#9ca3af]">
					<span>{t("internal.notes")}</span>
					<textarea
						aria-label={t("internal.notes")}
						value={repairForm.internalNotes}
						onChange={(event) =>
							setRepairForm((prev) => ({
								...prev,
								internalNotes: event.target.value,
							}))
						}
						placeholder={t("internal.notes")}
						className="h-16 rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
				</label>
			</div>
		</Modal>
	);
}

export default memo(AppRepairModal);
