import { memo, useCallback, useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import type { RepairPriority } from "../../types/database";
import Modal from "./Modal";
import PatternLockInput from "./PatternLockInput";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useCustomerStore } from "../stores/customerStore";
import { useFormsStore } from "../stores/formsStore";
import { useOperationsStore } from "../stores/operationsStore";
import { useRepairStore } from "../stores/repairStore";
import { useUiStore } from "../stores/uiStore";

const INITIAL_QUICK_CUSTOMER_FORM = {
	name: "",
	phone: "",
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

	const {
		customers,
		setSelectedCustomerId,
		setSelectedCustomer,
	} = useCustomerStore(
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
			errors.name = "Name is required.";
		}
		if (!quickCustomerForm.phone.trim()) {
			errors.phone = "Phone is required.";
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
		}, "Customer created and selected.");
	}, [
		quickCustomerForm,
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
			errors.customerId = "Select a customer.";
		}
		if (!repairForm.deviceBrand.trim()) {
			errors.deviceBrand = "Device brand is required.";
		}
		if (!repairForm.deviceModel.trim()) {
			errors.deviceModel = "Device model is required.";
		}
		if (!repairForm.deviceColor.trim()) {
			errors.deviceColor = "Device color is required.";
		}
		if (!repairForm.issueDescription.trim()) {
			errors.issueDescription = "Issue description is required.";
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
			editingRepairId ? "Repair updated." : "Repair ticket created.",
		);
	}, [
		repairForm,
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

	return (
		<Modal
			title={editingRepairId ? "Edit Repair" : "New Repair"}
			open={isRepairModalOpen}
			onClose={closeRepairModal}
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
									: "Select customer"}
							</button>
							{isRepairCustomerMenuOpen ? (
								<div className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 space-y-2 rounded-md border border-[#2a2a35] bg-[#0f0f10] p-2 shadow-lg">
									<input
										value={repairCustomerSearch}
										onChange={(event) =>
											setRepairCustomerSearch(event.target.value)
										}
										placeholder="Search by name or phone"
										className="w-full rounded-md border border-[#2a2a35] bg-[#121218] px-3 py-2 text-sm"
									/>
									<div className="max-h-36 overflow-auto rounded-md border border-[#2a2a35] bg-[#121218] p-1">
										{filteredRepairCustomers.length < 1 ? (
											<p className="px-2 py-1 text-xs text-[#6b7280]">
												No customer matches.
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
											Clear
										</button>
										<button
											type="button"
											onClick={() => {
												setRepairCustomerSearch("");
												setIsRepairCustomerMenuOpen(false);
											}}
											className="rounded border border-[#2a2a35] px-2 py-1 text-[11px]"
										>
											Close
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
							{isQuickCustomerOpen ? "Cancel New Customer" : "Add New Customer"}
						</button>
					</div>
					{selectedRepairCustomer ? (
						<p className="text-xs text-[#22c55e]">
							Selected: {selectedRepairCustomer.name} ({selectedRepairCustomer.phone})
						</p>
					) : (
						<p className="text-xs text-[#6b7280]">
							Select customer from the list or add a new one.
						</p>
					)}
					{repairErrors.customerId ? (
						<p className="text-xs text-[#ef4444]">{repairErrors.customerId}</p>
					) : null}
					{isQuickCustomerOpen ? (
						<div className="grid grid-cols-1 gap-2 md:grid-cols-2 rounded-md border border-[#2a2a35] bg-[#121218] p-2">
							<input
								value={quickCustomerForm.name}
								onChange={(event) =>
									setQuickCustomerForm((prev) => ({
										...prev,
										name: event.target.value,
									}))
								}
								placeholder="Customer name"
								className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							/>
							<input
								value={quickCustomerForm.phone}
								onChange={(event) =>
									setQuickCustomerForm((prev) => ({
										...prev,
										phone: event.target.value,
									}))
								}
								placeholder="Phone"
								className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							/>
							{quickCustomerErrors.name ? (
								<p className="text-xs text-[#ef4444]">{quickCustomerErrors.name}</p>
							) : null}
							{quickCustomerErrors.phone ? (
								<p className="text-xs text-[#ef4444]">{quickCustomerErrors.phone}</p>
							) : null}
							<input
								value={quickCustomerForm.email}
								onChange={(event) =>
									setQuickCustomerForm((prev) => ({
										...prev,
										email: event.target.value,
									}))
								}
								placeholder="Email (optional)"
								className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							/>
							<textarea
								value={quickCustomerForm.address}
								onChange={(event) =>
									setQuickCustomerForm((prev) => ({
										...prev,
										address: event.target.value,
									}))
								}
								placeholder="Address (optional)"
								className="h-10 rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							/>
							<button
								type="button"
								onClick={submitQuickCustomerFromRepair}
								className="md:col-span-2 rounded-md bg-[#22c55e] px-3 py-2 text-sm font-medium text-black"
							>
								Save And Use This Customer
							</button>
						</div>
					) : null}
				</div>
				<input
					value={repairForm.deviceBrand}
					onChange={(event) =>
						setRepairForm((prev) => ({
							...prev,
							deviceBrand: event.target.value,
						}))
					}
					list="repair-device-brand-options"
					placeholder="Search brand or type custom brand"
					className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
				/>
				<datalist id="repair-device-brand-options">
					{KNOWN_DEVICE_BRANDS.map((brand) => (
						<option key={brand} value={brand} />
					))}
				</datalist>
				<input
					value={repairForm.deviceModel}
					onChange={(event) =>
						setRepairForm((prev) => ({
							...prev,
							deviceModel: event.target.value,
						}))
					}
					placeholder="Device model"
					className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
				/>
				<input
					value={repairForm.deviceColor}
					onChange={(event) =>
						setRepairForm((prev) => ({
							...prev,
							deviceColor: event.target.value,
						}))
					}
					placeholder="Device color"
					className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
				/>
				<input
					value={repairForm.serialNumber}
					onChange={(event) =>
						setRepairForm((prev) => ({
							...prev,
							serialNumber: event.target.value,
						}))
					}
					placeholder="Serial number"
					className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
				/>
				<div className="md:col-span-2 space-y-2 rounded-lg border border-[#2a2a35] p-2">
					<div className="flex items-center justify-between gap-2">
						<p className="text-xs text-[#9ca3af]">Unlock Type</p>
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
								Text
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
								Pattern
							</button>
						</div>
					</div>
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
							value={repairForm.passwordPin}
							onChange={(event) =>
								setRepairForm((prev) => ({
									...prev,
									passwordPin: event.target.value,
								}))
							}
							placeholder="PIN/Password"
							className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
						/>
					)}
					<p className="text-[11px] text-[#6b7280]">
						Pattern will be saved securely as node order (example: 1-2-3-6).
					</p>
				</div>
				<select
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
							{priority}
						</option>
					))}
				</select>
				<input
					type="number"
					step="0.01"
					value={repairForm.deposit}
					onChange={(event) =>
						setRepairForm((prev) => ({
							...prev,
							deposit: event.target.value,
						}))
					}
					placeholder="Deposit paid now (optional)"
					className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
				/>
				<input
					type="number"
					step="0.01"
					value={repairForm.estimatedCost}
					onChange={(event) =>
						setRepairForm((prev) => ({
							...prev,
							estimatedCost: event.target.value,
						}))
					}
					placeholder="Estimated total repair cost"
					className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
				/>
				<input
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
				<select
					value={repairForm.assignedTechnicianId}
					onChange={(event) =>
						setRepairForm((prev) => ({
							...prev,
							assignedTechnicianId: event.target.value,
						}))
					}
					className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
				>
					<option value="">Assign technician</option>
					{technicians.rows.map((tech) => (
						<option key={tech.id} value={tech.id}>
							{tech.name}
						</option>
					))}
				</select>
				<textarea
					value={repairForm.issueDescription}
					onChange={(event) =>
						setRepairForm((prev) => ({
							...prev,
							issueDescription: event.target.value,
						}))
					}
					placeholder="Issue description"
					className="md:col-span-2 h-24 rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
				/>
				{repairErrors.issueDescription ? (
					<p className="text-xs text-[#ef4444]">{repairErrors.issueDescription}</p>
				) : null}
				<textarea
					value={repairForm.internalNotes}
					onChange={(event) =>
						setRepairForm((prev) => ({
							...prev,
							internalNotes: event.target.value,
						}))
					}
					placeholder="Internal notes"
					className="md:col-span-2 h-16 rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
				/>
				<button
					type="button"
					onClick={submitRepairForm}
					className="md:col-span-2 rounded-md bg-[#6366f1] px-3 py-2 text-sm font-medium text-white"
				>
					{editingRepairId ? "Update Repair" : "Create Repair"}
				</button>
			</div>
		</Modal>
	);
}

export default memo(AppRepairModal);
