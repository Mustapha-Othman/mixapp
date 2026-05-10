import {
	CalendarCheck,
	ImageUp,
	MoveLeft,
	MoveRight,
	Plus,
	Trash2,
} from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useShallow } from "zustand/react/shallow";
import { cn, RepairPrio, RepairStatus } from "../../lib/utils";
import Modal from "../components/Modal";
import StatusBadge from "../components/StatusBadge";
import { useLang } from "../hooks/useLang";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useCustomerStore } from "../stores/customerStore";
import { useFormsStore } from "../stores/formsStore";
import { useInventoryStore } from "../stores/inventoryStore";
import { useOperationsStore } from "../stores/operationsStore";
import { useRepairStore } from "../stores/repairStore";
import { toFileImageSrc } from "../utils/fileImageSrc";

function RepairJobDetailPage() {
	const { t, uiLanguage } = useLang();
	const navigate = useNavigate();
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
	const whatsAppEnabled = Boolean(bootstrap?.settings?.whatsappEnabled);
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
	const { selectedRepair, setSelectedRepairId, setSelectedRepair } =
		useRepairStore(
			useShallow((state) => ({
				selectedRepair: state.selectedRepair,
				setSelectedRepairId: state.setSelectedRepairId,
				setSelectedRepair: state.setSelectedRepair,
			})),
		);

	const {
		runTask,
		api,
		loadRepairDetail,
		loadRepairs,
		loadInvoices,
		loadReports,
		refreshBootstrap,
		openEditRepairModal,
		openCreateInvoiceModal,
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
		currentUser,
		addToast,
	} = useAppActionsStore(
		useShallow((state) => ({
			runTask: state.actions.runTask,
			api: state.actions.api,
			loadRepairDetail: state.actions.loadRepairDetail,
			loadRepairs: state.actions.loadRepairs,
			loadInvoices: state.actions.loadInvoices,
			loadReports: state.actions.loadReports,
			refreshBootstrap: state.actions.refreshBootstrap,
			openEditRepairModal: state.actions.openEditRepairModal,
			openCreateInvoiceModal: state.actions.openCreateInvoiceModal,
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
			currentUser: state.actions.currentUser,
			addToast: state.actions.addToast,
		})),
	);

	const [activePhotoIndex, setActivePhotoIndex] = useState<number | null>(null);
	const [isRefundPinModalOpen, setIsRefundPinModalOpen] = useState(false);
	const [refundPinValue, setRefundPinValue] = useState("");
	const [refundPinError, setRefundPinError] = useState("");
	const [isRepairRefundModalOpen, setIsRepairRefundModalOpen] = useState(false);
	const [repairRefundAmountDraft, setRepairRefundAmountDraft] = useState("");
	const [repairRefundReasonDraft, setRepairRefundReasonDraft] = useState("");

	const [isWhatsAppModalOpen, setIsWhatsAppModalOpen] = useState(false);
	const [whatsAppMessageDraft, setWhatsAppMessageDraft] = useState("");

	const handleOpenWhatsAppModal = () => {
		setWhatsAppMessageDraft(
			`Hello ${selectedRepair?.customer?.name || "customer"}, update for ticket ${selectedRepair?.ticketNumber}: your device status is ${selectedRepair?.status}.`,
		);
		setIsWhatsAppModalOpen(true);
	};

	const handleSendWhatsApp = () => {
		if (!whatsAppMessageDraft || !whatsAppMessageDraft.trim()) {
			return;
		}
		setIsWhatsAppModalOpen(false);
		void runTask(
			() =>
				api.whatsapp.sendCustomerMessage({
					customerId: selectedRepair?.customerId,
					repairJobId: selectedRepair?.id,
					message: whatsAppMessageDraft.trim(),
				}),
			"WhatsApp message sent",
		);
	};

	const refundPinResolverRef = useRef<
		((value: string | "cancelled") => void) | null
	>(null);
	const closeRefundPinModal = (value: string | "cancelled") => {
		setIsRefundPinModalOpen(false);
		setRefundPinValue("");
		setRefundPinError("");
		const resolver = refundPinResolverRef.current;
		refundPinResolverRef.current = null;
		resolver?.(value);
	};
	const requestRefundPinInput = () =>
		new Promise<string | "cancelled">((resolve) => {
			refundPinResolverRef.current = resolve;
			setRefundPinValue("");
			setRefundPinError("");
			setIsRefundPinModalOpen(true);
		});
	const closeRepairRefundModal = () => {
		setIsRepairRefundModalOpen(false);
		setRepairRefundAmountDraft("");
		setRepairRefundReasonDraft("");
	};

	const photoItems = useMemo(
		() =>
			(selectedRepair?.photos || []).map((photo: any) => ({
				...photo,
				src: toFileImageSrc(photo.filePath),
			})),
		[selectedRepair?.photos],
	);
	const photoCount = photoItems.length;
	const activePhoto =
		activePhotoIndex !== null &&
		activePhotoIndex >= 0 &&
		activePhotoIndex < photoCount
			? photoItems[activePhotoIndex]
			: null;

	const showPreviousPhoto = () => {
		setActivePhotoIndex((currentIndex) => {
			if (currentIndex === null || photoCount < 1) {
				return currentIndex;
			}
			return currentIndex - 1 < 0 ? photoCount - 1 : currentIndex - 1;
		});
	};

	const showNextPhoto = () => {
		setActivePhotoIndex((currentIndex) => {
			if (currentIndex === null || photoCount < 1) {
				return currentIndex;
			}
			return currentIndex + 1 > photoCount - 1 ? 0 : currentIndex + 1;
		});
	};

	useEffect(() => {
		if (photoCount < 1) {
			setActivePhotoIndex(null);
			return;
		}
		setActivePhotoIndex((currentIndex) => {
			if (currentIndex === null) {
				return currentIndex;
			}
			return currentIndex > photoCount - 1 ? photoCount - 1 : currentIndex;
		});
	}, [photoCount]);

	useEffect(() => {
		if (activePhotoIndex === null || photoCount < 1) {
			return;
		}

		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				setActivePhotoIndex(null);
				return;
			}
			if (event.key === "ArrowLeft") {
				event.preventDefault();
				setActivePhotoIndex((currentIndex) => {
					if (currentIndex === null) {
						return currentIndex;
					}
					return currentIndex - 1 < 0 ? photoCount - 1 : currentIndex - 1;
				});
				return;
			}
			if (event.key === "ArrowRight") {
				event.preventDefault();
				setActivePhotoIndex((currentIndex) => {
					if (currentIndex === null) {
						return currentIndex;
					}
					return currentIndex + 1 > photoCount - 1 ? 0 : currentIndex + 1;
				});
			}
		};

		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [activePhotoIndex, photoCount]);

	if (!selectedRepair) {
		return (
			<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-6 text-sm text-[#6b7280]">
				{t("repairDetail.selectRepairFromQueue")}
			</div>
		);
	}

	if (!bootstrap) {
		return null;
	}

	const repairStatusOptions = bootstrap.enums.repairStatus;
	const canIssueRefund =
		currentUser?.role === "ADMIN" || currentUser?.role === "CASHIER";
	const requestRefundPinIfRequired = async () => {
		let shouldRequirePin = true;
		try {
			const appConfig = await api.appConfig.get();
			shouldRequirePin = Boolean(
				appConfig?.refundPinConfirmationEnabled ?? true,
			);
		} catch {
			shouldRequirePin = true;
		}
		if (!shouldRequirePin) {
			return null;
		}
		const pinInput = await requestRefundPinInput();
		if (pinInput === "cancelled") {
			return "cancelled" as const;
		}
		return pinInput.trim();
	};
	const handleOpenRepairRefundModal = () => {
		if (!canIssueRefund) {
			return;
		}
		const repairInvoice = selectedRepair.invoice;
		if (!repairInvoice) {
			addToast("error", t("repairDetail.noInvoiceLinkedForRefund"));
			return;
		}
		if (repairInvoice.status === "VOID") {
			addToast("error", t("invoices.cannotRefundVoidInvoice"));
			return;
		}

		const maxRefundAmount = Math.max(0, toNumber(repairInvoice.amountPaid, 0));
		if (maxRefundAmount <= 0) {
			addToast("error", t("invoices.noPaidAmountToRefund"));
			return;
		}
		setRepairRefundAmountDraft(maxRefundAmount.toFixed(2));
		setRepairRefundReasonDraft("");
		setIsRepairRefundModalOpen(true);
	};
	const handleConfirmRepairRefund = () => {
		const repairInvoice = selectedRepair.invoice;
		if (!repairInvoice) {
			addToast("error", t("repairDetail.noInvoiceLinkedForRefund"));
			closeRepairRefundModal();
			return;
		}
		if (repairInvoice.status === "VOID") {
			addToast("error", t("invoices.cannotRefundVoidInvoice"));
			closeRepairRefundModal();
			return;
		}
		const maxRefundAmount = Math.max(0, toNumber(repairInvoice.amountPaid, 0));
		const refundAmount = Number.parseFloat(repairRefundAmountDraft);
		if (!Number.isFinite(refundAmount) || refundAmount <= 0) {
			addToast("error", t("invoices.refundAmountInvalid"));
			return;
		}
		if (refundAmount > maxRefundAmount + 0.0001) {
			addToast("error", t("invoices.refundAmountExceedsPaid"));
			return;
		}
		const refundReason = repairRefundReasonDraft.trim();
		closeRepairRefundModal();

		void runTask(async () => {
			// Close the amount/reason dialog before opening PIN confirmation.
			await new Promise((resolve) => window.setTimeout(resolve, 0));
			const pin = await requestRefundPinIfRequired();
			if (pin === "cancelled") {
				return { cancelled: true } as const;
			}
			await api.repairs.refund(
				selectedRepair.id,
				refundAmount,
				refundReason || null,
				pin,
			);
			await Promise.all([
				loadRepairDetail(selectedRepair.id),
				loadRepairs(),
				loadInvoices(),
				refreshBootstrap(),
				loadReports(),
			]);
		}, t("invoices.repairRefunded"));
	};

	const handleReturnRepairPart = (part: any) => {
		if (!selectedRepair?.invoice) {
			addToast("error", t("repairDetail.noInvoiceLinkedForRefund"));
			return;
		}
		if (selectedRepair.invoice.status === "VOID") {
			addToast("error", t("invoices.cannotRefundVoidInvoice"));
			return;
		}
		const maxQuantity = Math.max(0, Math.round(toNumber(part.quantity, 0)));
		const rawQuantity = window.prompt(
			uiLanguage === "ar"
				? `كمية القطعة المرتجعة؟ الحد الأقصى ${maxQuantity}`
				: `Quantity to return? Max ${maxQuantity}`,
			"1",
		);
		if (rawQuantity === null) {
			return;
		}
		const quantity = Math.round(toNumber(rawQuantity, 0));
		if (quantity < 1 || quantity > maxQuantity) {
			addToast("error", t("invoices.refundAmountInvalid"));
			return;
		}
		const refundAmount = quantity * Math.max(0, toNumber(part.unitCost, 0));
		const partName =
			part.inventoryItem?.name || part.partName || t("repairDetail.part");
		void runTask(async () => {
			const pin = await requestRefundPinIfRequired();
			if (pin === "cancelled") {
				return { cancelled: true } as const;
			}
			await api.repairs.refund(
				selectedRepair.id,
				Math.min(
					refundAmount,
					Math.max(0, toNumber(selectedRepair.invoice?.amountPaid, 0)),
				),
				uiLanguage === "ar"
					? `مرتجع قطعة صيانة: ${partName}`
					: `Repair part return: ${partName}`,
				pin,
				{
					parts: [{ repairJobPartId: part.id, quantity }],
					laborAmount: 0,
				},
			);
			await Promise.all([
				loadRepairDetail(selectedRepair.id),
				loadRepairs(),
				loadInvoices(),
				loadInventory(500),
				refreshLowStock(),
				refreshBootstrap(),
				loadReports(),
			]);
		}, uiLanguage === "ar" ? "تم إرجاع قطعة الصيانة." : "Repair part returned.");
	};

	return (
		<div className="space-y-4 animate-page">
			<div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
				<div>
					<p className="text-sm text-[#6b7280]">{t("repairDetail.ticket")}</p>
					<p className="text-base font-semibold text-[#f1f1f3] flex items-center">
						{selectedRepair.ticketNumber}
					</p>
				</div>
				<div className="ml-6 flex items-end gap-2">
					<label className="flex flex-col gap-1 text-sm text-[#9ca3af]">
						<span>{t("common.status")}</span>
						<select
							aria-label={t("common.status")}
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
								}, t("repairDetail.repairStatusUpdated"))
							}
							className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1 text-xs"
						>
							{repairStatusOptions.map((status: string) => (
								<option key={status} value={status}>
									{RepairStatus(status, t)}
								</option>
							))}
						</select>
					</label>
					<StatusBadge
						textsize="text-lg!"
						value={RepairPrio(selectedRepair.priority, t)}
					/>
				</div>
				<div className="mr-auto flex gap-3 justify-end! flex-1">
					<button
						type="button"
						onClick={() => openEditRepairModal(selectedRepair)}
						className="rounded-md border border-[#2a2a35] px-3 py-1 text-xs"
					>
						{t("repairDetail.editRepair")}
					</button>
					<button
						type="button"
						onClick={() =>
							void runTask(
								() =>
									api.repairs
										.generateTicketPdf(selectedRepair.id)
										.then(() => undefined),
								t("repairDetail.ticketGenerated"),
							)
						}
						className="rounded-md border border-[#2a2a35] px-3 py-1 text-xs"
					>
						{t("repairDetail.printTicket")}
					</button>
					{whatsAppEnabled ? (
						<button
							type="button"
							onClick={handleOpenWhatsAppModal}
							className="rounded-md border border-[#2a2a35] px-3 py-1 text-xs"
						>
							Send WhatsApp
						</button>
					) : null}
					<button
						type="button"
						onClick={() => {
							const subtotal = Math.max(
								toNumber(selectedRepair.partsCost, 0) +
									toNumber(selectedRepair.laborCost, 0),
								0,
							);
							const fallbackSubtotal = toNumber(
								selectedRepair.finalCost,
								toNumber(selectedRepair.estimatedCost, 0),
							);
							openCreateInvoiceModal({
								customerId: `${selectedRepair.customerId}`,
								repairJobId: `${selectedRepair.id}`,
								subtotal: `${subtotal > 0 ? subtotal : fallbackSubtotal}`,
								amountPaid: `${Math.max(toNumber(selectedRepair.deposit, 0), 0)}`,
								status: "PAID",
							});
						}}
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
							}, t("repairDetail.markedAsReady"))
						}
						className="rounded-md border border-[#2a2a35] px-3 py-1 text-xs"
					>
						{t("repairDetail.markReady")}
					</button>
					<button
						type="button"
						onClick={() =>
							void runTask(async () => {
								await api.repairs.updateStatus(selectedRepair.id, "DELIVERED");
								// Explicitly mark the linked invoice as PAID if one exists
								const linkedInvoiceId = selectedRepair.invoice?.id;
								if (linkedInvoiceId) {
									try {
										await api.invoices.updateStatus(linkedInvoiceId, "PAID");
									} catch {
										// backend already handled it via markRepairDeliveredInvoice
									}
								}
								await Promise.all([
									loadRepairDetail(selectedRepair.id),
									loadInvoices(),
									refreshBootstrap(),
									loadReports(),
								]);
							}, t("repairDetail.markedAsDelivered"))
						}
						className="rounded-md bg-[#22c55e]  px-3 py-1 text-xs text-white"
					>
						{t("repairDetail.markDelivered")}
					</button>
					{canIssueRefund ? (
						<button
							type="button"
							onClick={handleOpenRepairRefundModal}
							className="rounded-md border border-[#f59e0b]/50 px-3 py-1 text-xs text-[#f59e0b]"
						>
							{t("common.refund")}
						</button>
					) : null}
				</div>
			</div>

			<div className="grid grid-cols-1 gap-4 xl:grid-cols-4">
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<p className="text-lg text-[#6b7280] font-bold">{t("r.customer")}</p>
					<p className="mt-1 text-2xl! font-medium text-[#f1f1f3]">
						{selectedRepair.customer?.name}
					</p>
					<p className="text-md text-[#9ca3af]">
						{t("common.phone")}: {selectedRepair.customer?.phone}
					</p>
					<button
						type="button"
						onClick={() => {
							setSelectedCustomerId(selectedRepair.customerId);
							setPage("customers");
							navigate("/customers");
						}}
						className="mt-2 rounded border border-[#2a2a35] px-2 py-1 text-[11px]"
					>
						{t("repairDetail.openCustomer")}
					</button>
				</div>
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<p className="text-lg text-[#6b7280] font-bold">{t("r.device")}</p>
					<p className="mt-1 text-2xl font-medium text-[#f1f1f3]">
						{selectedRepair.deviceBrand} {selectedRepair.deviceModel}
					</p>
					<p className="text-2xl text-[#9ca3af]">
						{t("repairDetail.color")} {selectedRepair.deviceColor} •{" "}
						{t("repairDetail.serial")} {selectedRepair.serialNumber || "-"}
					</p>
					<p className="text-2xl text-[#9ca3af]">
						{t("repairDetail.pinPassword")}{" "}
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
							{selectedRepair.passwordPin
								? t("repairDetail.hidePinPassword")
								: t("repairDetail.showPinPassword")}
						</button>
					) : null}
					<p className="mt-2 text-lg text-[#9ca3af]">
						{t("repairDetail.received")}{" "}
						{safeDateLabel(selectedRepair.receivedAt)}
					</p>
					<p className="text-lg">
						{t("repairDetail.daysLeft")}{" "}
						<span className={getDeliveryRemainingClass(selectedRepair)}>
							{getDeliveryRemainingLabel(selectedRepair)}
						</span>
					</p>
					<p className="text-lg">
						{t("repairDetail.inRepair")}{" "}
						<span className={getRepairDurationClass(selectedRepair)}>
							{getRepairDurationLabel(selectedRepair)}
						</span>
					</p>
				</div>
				<div className="rounded-xl border border-[#2a2a35] bg-main/20 dark:bg-main/80 p-4">
					<p className="text-xl text-main dark:text-white font-bold mb-4">
						{t("repairModal.issueDescription")}
					</p>
					<p className="text-lg whitespace-pre-wrap">
						{selectedRepair.issueDescription}
					</p>
				</div>
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<p className="text-xl text-main font-bold">
						{t("repairDetail.costBreakdown")}
					</p>
					<p className="mt-1 text-xl text-[#9ca3af] font-light!">
						{t("repairDetail.parts")}: {money(selectedRepair.partsCost || 0)}
					</p>
					<p className="text-xl text-[#9ca3af] font-light!">
						{t("repairDetail.labor")}: {money(selectedRepair.laborCost)}
					</p>
					<p className="mt-1 text-2xl font-bold text-[#f1f1f3]">
						{t("common.total")}:{" "}
						{money(
							(selectedRepair.partsCost || 0) +
								toNumber(selectedRepair.laborCost, 0),
						)}
					</p>
				</div>
			</div>

			<div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<h3 className="mb-2 text-md font-bold text-[#f1f1f3]">
						{t("diagnosis.repair")}
					</h3>
					<label className="flex flex-col gap-1 text-[11px] text-[#9ca3af]">
						<textarea
							aria-label={t("diagnosis.repair")}
							className="h-25 w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] p-2 text-lg!"
							value={diagnosisDraft}
							onChange={(event) => setDiagnosisDraft(event.target.value)}
						/>
					</label>
					<div
						className={cn(
							"mt-2 flex gap-2",
							uiLanguage === "ar" ? "justify-end" : "justify-start",
						)}
					>
						<label className="flex w-fit flex-row items-center gap-3 text-lg! text-[#9ca3af]">
							<span>{t("repairDetail.labor")}</span>
							<input
								aria-label={t("repairDetail.laborCostPlaceholder")}
								type="number"
								step="0.01"
								value={laborCostDraft}
								onChange={(event) => setLaborCostDraft(event.target.value)}
								className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1 w-fit max-w-fit"
								placeholder={t("repairDetail.laborCostPlaceholder")}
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
									}, t("repairDetail.diagnosisUpdated"))
								}
								className="rounded-md bg-[#6366f1] px-3 py-1 text-xs text-white"
							>
								{t("common.add")}
							</button>
						</label>
					</div>
				</div>

				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<h3 className="mb-2 text-md font-semibold text-[#f1f1f3]">
						{t("internal.notes")}
					</h3>
					<label className="flex flex-col gap-1 text-[11px] text-[#9ca3af]">
						<textarea
							aria-label={t("internal.notes")}
							className="h-25 w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] p-2 text-xs"
							value={notesDraft}
							onChange={(event) => setNotesDraft(event.target.value)}
						/>
					</label>
					<div className="flex justify-end">
						<button
							type="button"
							onClick={() =>
								void runTask(async () => {
									await api.repairs.update(selectedRepair.id, {
										internalNotes: notesDraft,
									});
									await loadRepairDetail(selectedRepair.id);
								}, t("repairDetail.notesUpdated"))
							}
							className="mt-2 rounded-md bg-[#6366f1] px-3 py-1 text-xs text-white"
						>
							{t("repairDetail.saveNotes")}
						</button>
					</div>
				</div>
			</div>

			<div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<h3 className="mb-2 text-md font-semibold text-[#f1f1f3]">
						{t("repairDetail.partsUsed")}
					</h3>
					<div className="mb-2 flex gap-2  justify-start items-center place-content-start">
						<label className=" felx-1 flex flex-col gap-1 text-sm text-[#9ca3af]">
							<span>{t("repairDetail.item")}</span>
							<select
								aria-label={t("repairDetail.item")}
								value={partForm.inventoryItemId}
								onChange={(event) =>
									setPartForm((prev: any) => ({
										...prev,
										inventoryItemId: event.target.value,
									}))
								}
								className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1 text-sm! rtl!"
								dir="rtl"
							>
								<option value="">
									{t("repairDetail.selectInventoryOptional")}
								</option>
								{inventory.rows.map((item: any) => (
									<option
										key={item.id}
										value={item.id}
										disabled={item.quantity <= 0}
									>
										{item.name} ({item.quantity})
										{item.quantity <= 0 && "(برجاء اعادة الملئ)"}
									</option>
								))}
							</select>
						</label>
						<label className="flex-1 flex flex-col gap-1 text-sm text-[#9ca3af]">
							<span>{t("repairDetail.manualPartName")}</span>
							<input
								aria-label={t("repairDetail.manualPartName")}
								type="text"
								value={partForm.manualPartName}
								onChange={(event) =>
									setPartForm((prev: any) => ({
										...prev,
										manualPartName: event.target.value,
									}))
								}
								placeholder={t("repairDetail.manualPartNamePlaceholder")}
								className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1 text-md!"
							/>
						</label>
						<label className="flex flex-col gap-1 text-sm text-[#9ca3af] max-w-15">
							<span>{t("repairDetail.qty")}</span>
							<input
								aria-label={t("repairDetail.qty")}
								type="text"
								min={1}
								value={partForm.qty}
								onChange={(event) =>
									setPartForm((prev: any) => ({
										...prev,
										qty: event.target.value,
									}))
								}
								className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1 text-md!"
								placeholder={t("repairDetail.qty")}
							/>
						</label>
						<label className="flex flex-col gap-1 text-sm text-[#9ca3af] max-w-30">
							<span>{t("main.unitCost")}</span>
							<input
								aria-label={t("main.unitCost")}
								type="text"
								min={0}
								step="0.01"
								value={partForm.unitCost}
								onChange={(event) =>
									setPartForm((prev: any) => ({
										...prev,
										unitCost: event.target.value,
									}))
								}
								className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1 text-md!"
								placeholder={t("main.unitCost")}
							/>
						</label>
					</div>
					<div className="flex justify-end gap-4 pb-4 items-center">
						<p className="mb-2 text-sm text-[#9ca3af] flex-1">
							{t("repairDetail.selectInventoryOrEnterManualPart")}
						</p>
						<button
							type="button"
							onClick={() =>
								void runTask(async () => {
									const parsedInventoryItemId = Number.parseInt(
										`${partForm.inventoryItemId || ""}`,
										10,
									);
									const inventoryPartId =
										Number.isInteger(parsedInventoryItemId) &&
										parsedInventoryItemId > 0
											? parsedInventoryItemId
											: null;
									const manualPartName =
										`${partForm.manualPartName || ""}`.trim();
									if (!inventoryPartId && !manualPartName) {
										throw new Error("repairDetail.selectPartOrManualPartToAdd");
									}
									await api.repairs.addPart(
										selectedRepair.id,
										inventoryPartId,
										Number(partForm.qty),
										partForm.unitCost ? Number(partForm.unitCost) : null,
										manualPartName || null,
									);
									setPartForm({
										inventoryItemId: "",
										manualPartName: "",
										qty: "1",
										unitCost: "",
									});
									await Promise.all([
										loadRepairDetail(selectedRepair.id),
										loadInventory(500),
										refreshLowStock(),
									]);
								}, t("repairDetail.partAdded"))
							}
							className="md:col-span-6 rounded-md bg-[#22c55e] px-2 py-1 text-xs text-black flex gap-1 items-center justify-center text-white w-fit"
						>
							{t("common.add")}

							<Plus />
						</button>
					</div>

					<div className="space-y-1 flex gap-1 flex-col">
						{(selectedRepair.parts || []).map((part: any) => (
							<div
								key={part.id}
								className="flex items-center gap-4 rounded border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-xs"
							>
								{part.inventoryItem?.imagePath ? (
									<img
										src={
											toFileImageSrc(part.inventoryItem.imagePath) || undefined
										}
										alt={part.inventoryItem?.name || t("repairDetail.part")}
										className="h-8 w-8 rounded border border-[#2a2a35] object-cover"
									/>
								) : (
									<div className="h-8 w-8 rounded border border-dashed border-[#2a2a35]" />
								)}
								<div className="text-md flex gap-1 items-center">
									<span className="text-main font-bold ">
										{part.inventoryItem?.name ||
											part.partName ||
											t("repairDetail.part")}
									</span>
									• {t("repairDetail.qty")}{" "}
									<span className="size-6 rounded-full bg-main flex justify-center items-center text-white text-sm font-bold">
										{part.quantity}
									</span>{" "}
									•
									<span className="text-main font-bold">
										{money(part.unitCost)}
									</span>
								</div>
								<button
									type="button"
									onClick={() => handleReturnRepairPart(part)}
									className="ml-auto rounded border border-[#f59e0b]/60 px-2 py-1 text-[10px] text-[#fbbf24]"
								>
									{uiLanguage === "ar" ? "مرتجع" : "Return"}
								</button>
								<button
									type="button"
									onClick={() => {
										if (!window.confirm(t("repairDetail.deletePartConfirm"))) {
											return;
										}
										void runTask(async () => {
											await api.repairs.deletePart(part.id);
											await Promise.all([
												loadRepairDetail(selectedRepair.id),
												loadInventory(500),
												refreshLowStock(),
											]);
										}, t("repairDetail.partDeleted"));
									}}
									className="rounded border border-[#ef4444]/50 px-2 py-1 text-[10px] text-[#ef4444]"
								>
									{t("common.delete")}
								</button>
							</div>
						))}
					</div>
				</div>

				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<h3 className="mb-2 text-md font-semibold text-[#f1f1f3]">
						{t("repairDetail.timelineAndPhotos")}
					</h3>
					<div className="space-y-1 mb-6">
						{(selectedRepair.statusHistory || []).map((item: any) => (
							<div
								key={item.id}
								className="rounded border border-[#2a2a35] font-bold bg-[#0f0f10] px-3 py-2 text-sm flex gap-1 items-center"
							>
								{item.fromStatus
									? RepairStatus(item.fromStatus, t) || item.fromStatus
									: t("repairDetail.newStatus")}{" "}
								{uiLanguage === "ar" ? (
									<MoveLeft className="size-5 text-main stroke-3" />
								) : (
									<MoveRight className="size-5 text-main stroke-3" />
								)}
								{item.toStatus
									? RepairStatus(item.toStatus, t) || item.toStatus
									: "-"}{" "}
								<CalendarCheck className="size-5 text-main" />{" "}
								{safeDateLabel(item.changedAt)}
							</div>
						))}
					</div>
					<div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-3 border-t border-gray-400 pt-6 justify-center items-center">
						<div className="text-md text-[#9ca3af] col-span-2">
							<p>
								صور الصيانه يمكنك رفع عدد لامحدود من الصور لشغلك للرجوع لها
								لاحقا
							</p>
						</div>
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
								}, t("repairDetail.photoSaved"))
							}
							className="rounded-md border border-[#2a2a35] px-6 py-1 text-xs flex gap-1 items-center text-center justify-center bg-main text-white"
						>
							{t("common.upload")}
							<ImageUp />
						</button>
					</div>
					<div className="mt-6 space-y-1">
						{photoCount > 0 ? (
							<div className="grid grid-cols-2 gap-2 md:grid-cols-4">
								{photoItems.map((photo: any, index: number) => (
									<div key={photo.id} className="relative group">
										<button
											type="button"
											disabled={!photo.src}
											onClick={() => setActivePhotoIndex(index)}
											className="w-full overflow-hidden rounded border border-[#2a2a35] bg-[#0f0f10] text-left transition hover:border-[#6366f1] disabled:cursor-not-allowed disabled:opacity-50"
										>
											{photo.src ? (
												<img
													src={photo.src}
													alt={
														photo.caption ||
														`${t("repairDetail.photo")} ${index + 1}`
													}
													className="h-28 w-full object-cover"
												/>
											) : (
												<div className="h-28 w-full border-b border-dashed border-[#2a2a35]" />
											)}
											<div className="px-2 py-1">
												<p className="text-sm! text-center font-bold text-[#9ca3af]">
													{safeDateLabel(photo.createdAt)}
												</p>
											</div>
										</button>
										<button
											type="button"
											onClick={(e) => {
												e.stopPropagation();
												if (
													!window.confirm(t("repairDetail.deletePhotoConfirm"))
												) {
													return;
												}
												void runTask(async () => {
													await api.repairs.deletePhoto(photo.id);
													await loadRepairDetail(selectedRepair.id);
												}, t("repairDetail.photoDeleted"));
											}}
											className="absolute top-1 right-1 p-1.5 bg-red-500/80 hover:bg-red-600 rounded-md text-white opacity-0 group-hover:opacity-100 transition-opacity z-10"
											title={t("common.delete")}
										>
											<Trash2 className="size-4" />
										</button>
									</div>
								))}
							</div>
						) : (
							<p className="rounded border border-dashed border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-xs text-[#6b7280]">
								{t("repairDetail.noPhotosUploadedYet")}
							</p>
						)}
					</div>
				</div>
			</div>

			{activePhoto ? (
				<div
					className="fixed inset-0 z-[70] bg-black/90 p-3 md:p-6"
					onClick={() => setActivePhotoIndex(null)}
				>
					<div
						className="mx-auto flex h-full w-full max-w-6xl flex-col"
						onClick={(event) => event.stopPropagation()}
					>
						<div className="mb-2 flex items-center justify-between gap-2">
							<p className="text-xs text-[#d1d5db]">
								{activePhotoIndex! + 1} / {photoCount}
							</p>
							<div className="flex items-center gap-2">
								{photoCount > 1 ? (
									<>
										<button
											type="button"
											onClick={showPreviousPhoto}
											className="rounded border border-[#2a2a35] bg-[#11131b] px-3 py-1 text-xs dark:text-[#f1f1f3] text-white"
										>
											{t("common.prev")}
										</button>
										<button
											type="button"
											onClick={showNextPhoto}
											className="rounded border border-[#2a2a35] bg-[#11131b] px-3 py-1 text-xs dark:text-[#f1f1f3] text-white"
										>
											{t("common.next")}
										</button>
									</>
								) : null}
								<button
									type="button"
									onClick={() => {
										if (!window.confirm(t("repairDetail.deletePhotoConfirm"))) {
											return;
										}
										void runTask(async () => {
											await api.repairs.deletePhoto(activePhoto!.id);
											setActivePhotoIndex(null);
											await loadRepairDetail(selectedRepair.id);
										}, t("repairDetail.photoDeleted"));
									}}
									className="rounded border border-red-500/50 bg-red-500/20 px-3 py-1 text-xs text-red-400 hover:bg-red-500/30 flex items-center gap-1"
								>
									<Trash2 className="size-3" />
									{t("common.delete")}
								</button>
								<button
									type="button"
									onClick={() => setActivePhotoIndex(null)}
									className="rounded border border-[#2a2a35] bg-[#11131b] px-3 py-1 text-xs dark:text-[#f1f1f3] text-white"
								>
									{t("common.close")}
								</button>
							</div>
						</div>
						<div className="flex min-h-0 flex-1 items-center justify-center rounded border border-[#2a2a35] bg-[#0f0f10]">
							<img
								src={activePhoto.src || undefined}
								alt={
									activePhoto.caption ||
									`${t("repairDetail.photo")} ${(activePhotoIndex || 0) + 1}`
								}
								className="h-full w-full object-contain"
							/>
						</div>
						<div className="mt-2 space-y-1">
							{activePhoto.caption ? (
								<p className="text-sm text-[#f1f1f3]">{activePhoto.caption}</p>
							) : null}
							<p className="truncate text-xs text-[#9ca3af]">
								{activePhoto.filePath}
							</p>
						</div>
						{photoCount > 1 ? (
							<div className="mt-2 grid max-h-24 grid-cols-4 gap-2 overflow-auto md:grid-cols-8">
								{photoItems.map((photo: any, index: number) => (
									<button
										key={photo.id}
										type="button"
										onClick={() => setActivePhotoIndex(index)}
										className={`overflow-hidden rounded border ${
											index === activePhotoIndex
												? "border-[#6366f1]"
												: "border-[#2a2a35]"
										}`}
									>
										<img
											src={photo.src || undefined}
											alt={
												photo.caption ||
												`${t("repairDetail.photo")} ${index + 1}`
											}
											className="h-16 w-full object-cover"
										/>
									</button>
								))}
							</div>
						) : null}
					</div>
				</div>
			) : null}
			<Modal
				title={t("common.refund")}
				open={isRefundPinModalOpen}
				onClose={() => closeRefundPinModal("cancelled")}
			>
				<div className="space-y-3">
					<p className="text-sm text-[#9ca3af]">
						{t("invoices.refundPinPrompt")}
					</p>
					<label className="space-y-1">
						<span className="text-[11px] text-[#9ca3af]">PIN</span>
						<input
							type="password"
							inputMode="numeric"
							autoFocus
							value={refundPinValue}
							onChange={(event) => {
								setRefundPinValue(event.target.value);
								if (refundPinError) {
									setRefundPinError("");
								}
							}}
							onKeyDown={(event) => {
								if (event.key !== "Enter") {
									return;
								}
								closeRefundPinModal(refundPinValue.trim());
							}}
							className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
						/>
					</label>
					{refundPinError ? (
						<p className="text-xs text-[#ef4444]">{refundPinError}</p>
					) : null}
					<div className="flex justify-end gap-2">
						<button
							type="button"
							onClick={() => closeRefundPinModal("cancelled")}
							className="rounded-md border border-[#2a2a35] px-3 py-1.5 text-xs"
						>
							{t("common.cancel")}
						</button>
						<button
							type="button"
							onClick={() => {
								closeRefundPinModal(refundPinValue.trim());
							}}
							className="rounded-md bg-[#6366f1] px-3 py-1.5 text-xs font-medium text-white"
						>
							{t("common.save")}
						</button>
					</div>
				</div>
			</Modal>
			<Modal
				title={t("common.refund")}
				open={isRepairRefundModalOpen}
				onClose={closeRepairRefundModal}
			>
				<div className="space-y-3">
					<label className="space-y-1">
						<span className="text-[11px] text-[#9ca3af]">
							{t("common.amount")}
						</span>
						<input
							type="number"
							step="0.01"
							min={0}
							value={repairRefundAmountDraft}
							onChange={(event) =>
								setRepairRefundAmountDraft(event.target.value)
							}
							className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							placeholder={t("common.amount")}
						/>
					</label>
					<label className="space-y-1">
						<span className="text-[11px] text-[#9ca3af]">
							{t("invoices.refundReasonOptional")}
						</span>
						<textarea
							value={repairRefundReasonDraft}
							onChange={(event) =>
								setRepairRefundReasonDraft(event.target.value)
							}
							className="h-20 w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							placeholder={t("invoices.refundReasonOptional")}
						/>
					</label>
					<div className="flex justify-end gap-2">
						<button
							type="button"
							onClick={closeRepairRefundModal}
							className="rounded-md border border-[#2a2a35] px-3 py-1.5 text-xs"
						>
							{t("common.cancel")}
						</button>
						<button
							type="button"
							onClick={handleConfirmRepairRefund}
							className="rounded-md bg-[#f59e0b] px-3 py-1.5 text-xs font-medium text-black"
						>
							{t("common.refund")}
						</button>
					</div>
				</div>
			</Modal>
			<Modal
				title="WhatsApp message"
				open={isWhatsAppModalOpen}
				onClose={() => setIsWhatsAppModalOpen(false)}
			>
				<div className="space-y-3">
					<label className="space-y-1">
						<span className="text-[11px] text-[#9ca3af]">Message</span>
						<textarea
							value={whatsAppMessageDraft}
							onChange={(event) => setWhatsAppMessageDraft(event.target.value)}
							className="h-32 w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							placeholder="Enter WhatsApp message"
						/>
					</label>
					<div className="flex justify-end gap-2">
						<button
							type="button"
							onClick={() => setIsWhatsAppModalOpen(false)}
							className="rounded-md border border-[#2a2a35] px-3 py-1.5 text-xs"
						>
							{t("common.cancel")}
						</button>
						<button
							type="button"
							onClick={handleSendWhatsApp}
							disabled={!whatsAppMessageDraft.trim()}
							className="rounded-md bg-[#22c55e] px-3 py-1.5 text-xs font-medium text-black disabled:opacity-50"
						>
							Send
						</button>
					</div>
				</div>
			</Modal>
		</div>
	);
}

export default memo(RepairJobDetailPage);
