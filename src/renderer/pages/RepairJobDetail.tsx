import { memo } from "react";
import { RepairPrio, RepairStatus } from "../../lib/utils";
import { useShallow } from "zustand/react/shallow";
import StatusBadge from "../components/StatusBadge";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useCustomerStore } from "../stores/customerStore";
import { useFormsStore } from "../stores/formsStore";
import { useInventoryStore } from "../stores/inventoryStore";
import { useOperationsStore } from "../stores/operationsStore";
import { useRepairStore } from "../stores/repairStore";
import { toFileImageSrc } from "../utils/fileImageSrc";

function RepairJobDetailPage() {
	const { setSelectedCustomerId } = useCustomerStore(
		useShallow((state) => ({
			setSelectedCustomerId: state.setSelectedCustomerId,
		})),
	);
	const { bootstrap } = useOperationsStore(
		useShallow((state) => ({
			bootstrap: state.bootstrap,
		})),
	);
	const {
		diagnosisDraft,
		setDiagnosisDraft,
		laborCostDraft,
		setLaborCostDraft,
		notesDraft,
		setNotesDraft,
		partForm,
		setPartForm,
		photoForm,
		setPhotoForm,
		isRevealingRepairPin,
	} = useFormsStore(
		useShallow((state) => ({
			diagnosisDraft: state.diagnosisDraft,
			setDiagnosisDraft: state.setDiagnosisDraft,
			laborCostDraft: state.laborCostDraft,
			setLaborCostDraft: state.setLaborCostDraft,
			notesDraft: state.notesDraft,
			setNotesDraft: state.setNotesDraft,
			partForm: state.partForm,
			setPartForm: state.setPartForm,
			photoForm: state.photoForm,
			setPhotoForm: state.setPhotoForm,
			isRevealingRepairPin: state.isRevealingRepairPin,
		})),
	);
	const { inventory } = useInventoryStore(
		useShallow((state) => ({
			inventory: state.inventory,
		})),
	);
	const { selectedRepair, setSelectedRepairId, setSelectedRepair } = useRepairStore(
		useShallow((state) => ({
			selectedRepair: state.selectedRepair,
			setSelectedRepairId: state.setSelectedRepairId,
			setSelectedRepair: state.setSelectedRepair,
		})),
	);

	const {
		t,
		runTask,
		api,
		loadRepairDetail,
		loadRepairs,
		loadInvoices,
		refreshBootstrap,
		openEditRepairModal,
		setPage,
		safeDateLabel,
		money,
		toNumber,
		loadInventory,
		refreshLowStock,
		toggleSelectedRepairPinVisibility,
		getDeliveryRemainingClass,
		getDeliveryRemainingLabel,
		getRepairDurationClass,
		getRepairDurationLabel,
	} = useAppActionsStore(
		useShallow((state) => ({
			t: state.actions.t,
			runTask: state.actions.runTask,
			api: state.actions.api,
			loadRepairDetail: state.actions.loadRepairDetail,
			loadRepairs: state.actions.loadRepairs,
			loadInvoices: state.actions.loadInvoices,
			refreshBootstrap: state.actions.refreshBootstrap,
			openEditRepairModal: state.actions.openEditRepairModal,
			setPage: state.actions.setPage,
			safeDateLabel: state.actions.safeDateLabel,
			money: state.actions.money,
			toNumber: state.actions.toNumber,
			loadInventory: state.actions.loadInventory,
			refreshLowStock: state.actions.refreshLowStock,
			toggleSelectedRepairPinVisibility:
				state.actions.toggleSelectedRepairPinVisibility,
			getDeliveryRemainingClass: state.actions.getDeliveryRemainingClass,
			getDeliveryRemainingLabel: state.actions.getDeliveryRemainingLabel,
			getRepairDurationClass: state.actions.getRepairDurationClass,
			getRepairDurationLabel: state.actions.getRepairDurationLabel,
		})),
	);

	if (!selectedRepair) {
		return (
			<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-6 text-sm text-[#6b7280]">
				Select a repair from the queue.
			</div>
		);
	}

	if (!bootstrap) {
		return null;
	}

	const repairStatusOptions = bootstrap.enums.repairStatus;

	return (
		<div className="space-y-4 animate-page">
			<div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
				<div>
					<p className="text-xs text-[#6b7280]">Ticket</p>
					<p className="text-base font-semibold text-[#f1f1f3]">
						{selectedRepair.ticketNumber}
					</p>
				</div>
				<div className="ml-6 flex items-center gap-2">
					<select
						value={selectedRepair.status}
						onChange={(event) =>
							void runTask(async () => {
								await api.repairs.updateStatus(
									selectedRepair.id,
									event.target.value,
								);
								await Promise.all([
									loadRepairDetail(selectedRepair.id),
									loadRepairs(),
									loadInvoices(),
									refreshBootstrap(),
								]);
							}, "Repair status updated.")
						}
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1 text-xs"
					>
						{repairStatusOptions.map((status: string) => (
							<option key={status} value={status}>
								{RepairStatus(status, t)}
							</option>
						))}
					</select>
					<StatusBadge
						textsize="text-lg!"
						value={RepairPrio(selectedRepair.priority, t)}
					/>
				</div>
				<div className="mr-auto flex gap-3">
					<button
						type="button"
						onClick={() => openEditRepairModal(selectedRepair)}
						className="rounded-md border border-[#2a2a35] px-3 py-1 text-xs"
					>
						Edit Repair
					</button>
					<button
						type="button"
						onClick={() =>
							void runTask(
								() =>
									api.repairs
										.generateTicketPdf(selectedRepair.id)
										.then(() => undefined),
								"Ticket generated.",
							)
						}
						className="rounded-md border border-[#2a2a35] px-3 py-1 text-xs"
					>
						Print Ticket
					</button>
					<button
						type="button"
						onClick={() =>
							void runTask(async () => {
								await api.invoices.create({ repairJobId: selectedRepair.id });
								await loadInvoices();
							}, "Invoice generated.")
						}
						className="rounded-md bg-[#6366f1] px-3 py-1 text-xs text-white"
					>
						{t("generate.invoice")}
					</button>
					<button
						type="button"
						onClick={() =>
							void runTask(async () => {
								await api.repairs.updateStatus(selectedRepair.id, "READY");
								await loadRepairDetail(selectedRepair.id);
							}, "Marked as ready.")
						}
						className="rounded-md border border-[#2a2a35] px-3 py-1 text-xs"
					>
						Mark Ready
					</button>
					<button
						type="button"
						onClick={() =>
							void runTask(async () => {
								await api.repairs.updateStatus(selectedRepair.id, "DELIVERED");
								await Promise.all([
									loadRepairDetail(selectedRepair.id),
									loadInvoices(),
									refreshBootstrap(),
								]);
							}, "Marked as delivered.")
						}
						className="rounded-md bg-[#22c55e] px-3 py-1 text-xs text-black"
					>
						Mark Delivered
					</button>
				</div>
			</div>

			<div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<p className="text-lg text-[#6b7280]">{t("r.customer")}</p>
					<p className="mt-1 text-2xl! font-medium text-[#f1f1f3]">
						{selectedRepair.customer?.name}
					</p>
					<p className="text-md text-[#9ca3af]">
						الهاتف: {selectedRepair.customer?.phone}
					</p>
					<button
						type="button"
						onClick={() => {
							setSelectedCustomerId(selectedRepair.customerId);
							setPage("customers");
						}}
						className="mt-2 rounded border border-[#2a2a35] px-2 py-1 text-[11px]"
					>
						Open Customer
					</button>
				</div>
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<p className="text-lg text-[#6b7280]">{t("r.device")}</p>
					<p className="mt-1 text-2xl font-medium text-[#f1f1f3]">
						{selectedRepair.deviceBrand} {selectedRepair.deviceModel}
					</p>
					<p className="text-2xl text-[#9ca3af]">
						Color {selectedRepair.deviceColor} • Serial{" "}
						{selectedRepair.serialNumber || "-"}
					</p>
					<p className="text-2xl text-[#9ca3af]">
						PIN/PASSWORD{" "}
						{selectedRepair.passwordPin
							? selectedRepair.passwordPin
							: selectedRepair.hasPasswordPin
								? "••••••"
								: "-"}
					</p>
					{selectedRepair.hasPasswordPin ? (
						<button
							type="button"
							onClick={toggleSelectedRepairPinVisibility}
							disabled={isRevealingRepairPin}
							className="mt-2 rounded border border-[#2a2a35] px-2 py-1 text-[11px] disabled:opacity-50"
						>
							{selectedRepair.passwordPin ? "Hide PIN/Password" : "Show PIN/Password"}
						</button>
					) : null}
					<p className="mt-2 text-lg text-[#9ca3af]">
						Received {safeDateLabel(selectedRepair.receivedAt)}
					</p>
					<p className="text-lg">
						Days Left{" "}
						<span className={getDeliveryRemainingClass(selectedRepair)}>
							{getDeliveryRemainingLabel(selectedRepair)}
						</span>
					</p>
					<p className="text-lg">
						In Repair{" "}
						<span className={getRepairDurationClass(selectedRepair)}>
							{getRepairDurationLabel(selectedRepair)}
						</span>
					</p>
				</div>
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<p className="text-xs text-[#6b7280]">Cost Breakdown</p>
					<p className="mt-1 text-xs text-[#9ca3af]">
						Parts: {money(selectedRepair.partsCost || 0)}
					</p>
					<p className="text-xs text-[#9ca3af]">
						Labor: {money(selectedRepair.laborCost)}
					</p>
					<p className="mt-1 text-sm font-semibold text-[#f1f1f3]">
						Total:{" "}
						{money(
							(selectedRepair.partsCost || 0) +
								toNumber(selectedRepair.laborCost, 0),
						)}
					</p>
				</div>
			</div>

			<div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<h3 className="mb-2 text-sm font-semibold text-[#f1f1f3]">
						{t("diagnosis.repair")}
					</h3>
					<textarea
						className="h-24 w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] p-2 text-xs"
						value={diagnosisDraft}
						onChange={(event) => setDiagnosisDraft(event.target.value)}
					/>
					<div className="mt-2 flex gap-2">
						<input
							type="number"
							step="0.01"
							value={laborCostDraft}
							onChange={(event) => setLaborCostDraft(event.target.value)}
							className="w-36 rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1 text-xs"
							placeholder="Labor cost"
						/>
						<button
							type="button"
							onClick={() =>
								void runTask(async () => {
									await api.repairs.update(selectedRepair.id, {
										diagnosis: diagnosisDraft,
										laborCost: Number(laborCostDraft),
									});
									await loadRepairDetail(selectedRepair.id);
								}, "Diagnosis updated.")
							}
							className="rounded-md bg-[#6366f1] px-3 py-1 text-xs text-white"
						>
							Save
						</button>
						<button
							type="button"
							onClick={() => {
								if (
									!window.confirm(
										`Delete repair ticket ${selectedRepair.ticketNumber}?`,
									)
								) {
									return;
								}
								void runTask(async () => {
									await api.repairs.delete(selectedRepair.id);
									setSelectedRepairId(null);
									setSelectedRepair(null);
									setPage("repairs");
									await Promise.all([
										loadRepairs(),
										loadInvoices(),
										loadInventory(200),
										refreshLowStock(),
										refreshBootstrap(),
									]);
								}, "Repair deleted.");
							}}
							className="rounded-md border border-[#ef4444]/50 px-3 py-1 text-xs text-[#ef4444]"
						>
							Delete
						</button>
					</div>
				</div>

				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<h3 className="mb-2 text-sm font-semibold text-[#f1f1f3]">
						{t("internal.notes")}
					</h3>
					<textarea
						className="h-24 w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] p-2 text-xs"
						value={notesDraft}
						onChange={(event) => setNotesDraft(event.target.value)}
					/>
					<button
						type="button"
						onClick={() =>
							void runTask(async () => {
								await api.repairs.update(selectedRepair.id, {
									internalNotes: notesDraft,
								});
								await loadRepairDetail(selectedRepair.id);
							}, "Notes updated.")
						}
						className="mt-2 rounded-md bg-[#6366f1] px-3 py-1 text-xs text-white"
					>
						Save Notes
					</button>
				</div>
			</div>

			<div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<h3 className="mb-2 text-sm font-semibold text-[#f1f1f3]">
						Parts Used
					</h3>
					<div className="mb-2 grid grid-cols-4 gap-2">
						<select
							value={partForm.inventoryItemId}
							onChange={(event) =>
								setPartForm((prev: any) => ({
									...prev,
									inventoryItemId: event.target.value,
								}))
							}
							className="col-span-2 rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1 text-xs"
						>
							<option value="">Item</option>
							{inventory.rows.map((item: any) => (
								<option key={item.id} value={item.id}>
									{item.name} ({item.quantity})
								</option>
							))}
						</select>
						<input
							type="number"
							min={1}
							value={partForm.qty}
							onChange={(event) =>
								setPartForm((prev: any) => ({
									...prev,
									qty: event.target.value,
								}))
							}
							className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1 text-xs"
							placeholder="Qty"
						/>
						<button
							type="button"
							onClick={() =>
								void runTask(async () => {
									if (!partForm.inventoryItemId) {
										throw new Error("Select a part to add.");
									}
									await api.repairs.addPart(
										selectedRepair.id,
										Number(partForm.inventoryItemId),
										Number(partForm.qty),
										partForm.unitCost ? Number(partForm.unitCost) : null,
									);
									setPartForm({ inventoryItemId: "", qty: "1", unitCost: "" });
									await Promise.all([
										loadRepairDetail(selectedRepair.id),
										loadInventory(500),
										refreshLowStock(),
									]);
								}, "Part added.")
							}
							className="rounded-md bg-[#22c55e] px-2 py-1 text-xs text-black"
						>
							Add
						</button>
					</div>
					<div className="space-y-1">
						{(selectedRepair.parts || []).map((part: any) => (
							<div
								key={part.id}
								className="flex items-center gap-2 rounded border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-xs"
							>
								{part.inventoryItem?.imagePath ? (
									<img
										src={
											toFileImageSrc(part.inventoryItem.imagePath) || undefined
										}
										alt={part.inventoryItem?.name || "Part"}
										className="h-8 w-8 rounded border border-[#2a2a35] object-cover"
									/>
								) : (
									<div className="h-8 w-8 rounded border border-dashed border-[#2a2a35]" />
								)}
								<span>
									{part.inventoryItem?.name || "Part"} • Qty {part.quantity} •{" "}
									{money(part.unitCost)}
								</span>
							</div>
						))}
					</div>
				</div>

				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<h3 className="mb-2 text-sm font-semibold text-[#f1f1f3]">
						Timeline & Photos
					</h3>
					<div className="space-y-1">
						{(selectedRepair.statusHistory || []).map((item: any) => (
							<div
								key={item.id}
								className="rounded border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-xs"
							>
								{item.fromStatus || "NEW"} → {item.toStatus} •{" "}
								{safeDateLabel(item.changedAt)}
							</div>
						))}
					</div>
					<div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-3">
						<input
							type="text"
							placeholder="Photo file path"
							value={photoForm.sourcePath}
							onChange={(event) =>
								setPhotoForm((prev: any) => ({
									...prev,
									sourcePath: event.target.value,
								}))
							}
							className="md:col-span-2 rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1 text-xs"
						/>
						<button
							type="button"
							onClick={() =>
								void runTask(async () => {
									const result = await api.repairs.addPhoto({
										repairJobId: selectedRepair.id,
										sourcePath: photoForm.sourcePath,
										caption: photoForm.caption,
									});
									if ("cancelled" in result && result.cancelled) {
										return;
									}
									setPhotoForm({ sourcePath: "", caption: "" });
									await loadRepairDetail(selectedRepair.id);
								}, "Photo saved.")
							}
							className="rounded-md border border-[#2a2a35] px-2 py-1 text-xs"
						>
							Upload
						</button>
					</div>
					<div className="mt-2 space-y-1">
						{(selectedRepair.photos || []).map((photo: any) => (
							<div
								key={photo.id}
								className="rounded border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-xs"
							>
								{photo.filePath}
							</div>
						))}
					</div>
				</div>
			</div>
		</div>
	);
}

export default memo(RepairJobDetailPage);
