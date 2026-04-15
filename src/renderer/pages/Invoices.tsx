import {
	Edit,
	File,
	PinIcon,
	Printer,
	PrinterIcon,
	PrinterX,
	Trash,
	Trash2,
	Trash2Icon,
	TrashIcon,
	Wrench,
	X,
} from "lucide-react";
import { memo, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { localizeErrorMessage } from "../../lib/lang";
import { invoicestatus } from "../../lib/utils";
import Modal from "../components/Modal";
import Pager from "../components/Pager";
import StatusBadge from "../components/StatusBadge";
import { useLang } from "../hooks/useLang";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useOperationsStore } from "../stores/operationsStore";

function InvoicesPage() {
	const { t, uiLanguage } = useLang();
	const {
		invoiceQuery,
		setInvoiceQuery,
		bootstrap,
		invoices,
		selectedInvoiceId,
		setSelectedInvoiceId,
		selectedInvoice,
		setSelectedInvoice,
	} = useOperationsStore(
		useShallow((state) => ({
			invoiceQuery: state.invoiceQuery,
			setInvoiceQuery: state.setInvoiceQuery,
			bootstrap: state.bootstrap,
			invoices: state.invoices,
			selectedInvoiceId: state.selectedInvoiceId,
			setSelectedInvoiceId: state.setSelectedInvoiceId,
			selectedInvoice: state.selectedInvoice,
			setSelectedInvoice: state.setSelectedInvoice,
		})),
	);

	const {
		openCreateInvoiceModal,
		money,
		toNumber,
		safeDateLabel,
		openEditInvoiceModal,
		openRepairDetail,
		runTask,
		api,
		loadInvoices,
		loadSales,
		loadInventory,
		refreshLowStock,
		refreshBootstrap,
		loadInvoiceDetail,
		loadReports,
		currentUser,
		addToast,
	} = useAppActionsStore(
		useShallow((state) => ({
			openCreateInvoiceModal: state.actions.openCreateInvoiceModal,
			money: state.actions.money,
			toNumber: state.actions.toNumber,
			safeDateLabel: state.actions.safeDateLabel,
			openEditInvoiceModal: state.actions.openEditInvoiceModal,
			openRepairDetail: state.actions.openRepairDetail,
			runTask: state.actions.runTask,
			api: state.actions.api,
			loadInvoices: state.actions.loadInvoices,
			loadSales: state.actions.loadSales,
			loadInventory: state.actions.loadInventory,
			refreshLowStock: state.actions.refreshLowStock,
			refreshBootstrap: state.actions.refreshBootstrap,
			loadInvoiceDetail: state.actions.loadInvoiceDetail,
			loadReports: state.actions.loadReports,
			currentUser: state.actions.currentUser,
			addToast: state.actions.addToast,
		})),
	);

	const [isRefundPinModalOpen, setIsRefundPinModalOpen] = useState(false);
	const [refundPinValue, setRefundPinValue] = useState("");
	const [refundPinError, setRefundPinError] = useState("");
	const refundPinResolverRef = useRef<
		((value: string | "cancelled") => void) | null
	>(null);

	const [isRefundDetailModalOpen, setIsRefundDetailModalOpen] = useState(false);
	const [refundAmountValue, setRefundAmountValue] = useState("");
	const [refundReasonValue, setRefundReasonValue] = useState("");
	const [refundMaxAmount, setRefundMaxAmount] = useState(0);
	const refundDetailResolverRef = useRef<
		((value: { amount: number; reason: string } | "cancelled") => void) | null
	>(null);

	if (!bootstrap) {
		return null;
	}
	const canIssueRefund =
		currentUser?.role === "ADMIN" || currentUser?.role === "CASHIER";

	const fromDateLabel = `${t("common.date")} (From)`;
	const toDateLabel = `${t("common.date")} (To)`;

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
	const closeRefundDetailModal = (
		value: { amount: number; reason: string } | "cancelled",
	) => {
		setIsRefundDetailModalOpen(false);
		const resolver = refundDetailResolverRef.current;
		refundDetailResolverRef.current = null;
		resolver?.(value);
	};
	const requestRefundDetailInput = (maxAmount: number) =>
		new Promise<{ amount: number; reason: string } | "cancelled">((resolve) => {
			refundDetailResolverRef.current = resolve;
			setRefundMaxAmount(maxAmount);
			setRefundAmountValue(`${maxAmount.toFixed(2)}`);
			setRefundReasonValue("");
			setIsRefundDetailModalOpen(true);
		});

	const handleRefundInvoice = async (invoice: any) => {
		if (!canIssueRefund) {
			return;
		}
		if (invoice.status === "VOID") {
			addToast("error", t("invoices.cannotRefundVoidInvoice"));
			return;
		}

		if (invoice.saleId) {
			void runTask(async () => {
				const pin = await requestRefundPinIfRequired();
				if (pin === "cancelled") {
					return { cancelled: true } as const;
				}
				await api.sales.void(invoice.saleId, pin);
				await Promise.all([
					loadSales(),
					loadInvoices(),
					selectedInvoiceId === invoice.id
						? loadInvoiceDetail(invoice.id)
						: Promise.resolve(),
					loadInventory(500),
					refreshLowStock(),
					refreshBootstrap(),
					loadReports(),
				]);
			}, t("invoices.saleRefunded"));
			return;
		}

		if (invoice.repairJobId) {
			const maxRefundAmount = Math.max(0, toNumber(invoice.amountPaid, 0));
			if (maxRefundAmount <= 0) {
				addToast("error", t("invoices.noPaidAmountToRefund"));
				return;
			}
			const detailInput = await requestRefundDetailInput(maxRefundAmount);
			if (detailInput === "cancelled") {
				return;
			}
			const parsedAmount = Number.parseFloat(detailInput.amount as any);
			if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
				addToast(
					"error",
					localizeErrorMessage(uiLanguage, "invoices.refundAmountInvalid"),
				);
				return;
			}
			if (parsedAmount > maxRefundAmount + 0.0001) {
				addToast(
					"error",
					localizeErrorMessage(uiLanguage, "invoices.refundAmountExceedsPaid"),
				);
				return;
			}

			void runTask(async () => {
				const pin = await requestRefundPinIfRequired();
				if (pin === "cancelled") {
					return { cancelled: true } as const;
				}
				await api.repairs.refund(
					invoice.repairJobId,
					parsedAmount,
					detailInput.reason.trim() || null,
					pin,
				);
				await Promise.all([
					loadInvoices(),
					selectedInvoiceId === invoice.id
						? loadInvoiceDetail(invoice.id)
						: Promise.resolve(),
					refreshBootstrap(),
					loadReports(),
				]);
			}, t("invoices.repairRefunded"));
			return;
		}

		addToast("error", t("invoices.refundAvailableForSaleOrRepairOnly"));
	};

	return (
		<>
			<div className="space-y-4 animate-page">
				<div className="flex flex-wrap items-end gap-2">
					<label className="flex flex-col gap-1 text-[11px] text-[#9ca3af]">
						<span>{t("common.status")}</span>
						<select
							aria-label={t("common.status")}
							value={invoiceQuery.status}
							onChange={(event) =>
								setInvoiceQuery((prev: any) => ({
									...prev,
									page: 1,
									status: event.target.value,
								}))
							}
							className="rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1 text-sm!"
						>
							<option value="">{t("invoices.allStatuses")}</option>
							{bootstrap.enums.invoiceStatus.map((status: string) => (
								<option key={status} value={status}>
									{invoicestatus(status, t)}
								</option>
							))}
						</select>
					</label>
					<label className="flex flex-col gap-1 text-[11px] text-[#9ca3af]">
						<span>{t("common.type")}</span>
						<select
							aria-label={t("common.type")}
							value={invoiceQuery.type}
							onChange={(event) =>
								setInvoiceQuery((prev: any) => ({
									...prev,
									page: 1,
									type: event.target.value,
								}))
							}
							className="rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1 text-sm!"
						>
							<option value="">{t("invoices.allTypes")}</option>
							<option value="repair">{t("invoices.repairType")}</option>
							<option value="sale">{t("invoices.saleType")}</option>
						</select>
					</label>
					<label className="flex flex-col gap-1 text-[11px] text-[#9ca3af]">
						<span>{fromDateLabel}</span>
						<input
							aria-label={fromDateLabel}
							type="date"
							value={invoiceQuery.from}
							onChange={(event) =>
								setInvoiceQuery((prev: any) => ({
									...prev,
									page: 1,
									from: event.target.value,
								}))
							}
							className="rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1 text-sm!"
						/>
					</label>
					<label className="flex flex-col gap-1 text-[11px] text-[#9ca3af]">
						<span>{toDateLabel}</span>
						<input
							aria-label={toDateLabel}
							type="date"
							value={invoiceQuery.to}
							onChange={(event) =>
								setInvoiceQuery((prev: any) => ({
									...prev,
									page: 1,
									to: event.target.value,
								}))
							}
							className="rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1 text-sm!"
						/>
					</label>
					<button
						type="button"
						onClick={openCreateInvoiceModal}
						className="ml-auto rounded-md bg-[#6366f1] px-3 py-1.5 text-xs font-medium text-white"
					>
						{t("invoices.createInvoice")}
					</button>
				</div>
				<div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
					<div className="overflow-hidden rounded-xl border border-[#2a2a35] bg-[#1a1a1f] xl:col-span-2">
						<div className="max-h-[65vh] overflow-auto">
							<table className="w-full text-left text-xs">
								<thead className="bg-[#0f0f10] text-[#9ca3af]">
									<tr>
										<th className="px-3 py-2">{t("invoices.invoiceNumber")}</th>
										<th className="px-3 py-2">{t("common.customer")}</th>
										<th className="px-3 py-2">{t("invoices.cashier")}</th>
										<th className="px-3 py-2">{t("common.type")}</th>
										<th className="px-3 py-2">{t("common.total")}</th>
										<th className="px-3 py-2">{t("common.status")}</th>
										<th className="px-3 py-2">{t("common.date")}</th>
										<th className="px-3 py-2">{t("common.actions")}</th>
									</tr>
								</thead>
								<tbody>
									{invoices.rows.map((invoice: any) => (
										<tr
											key={invoice.id}
											onClick={() => setSelectedInvoiceId(invoice.id)}
											className={`cursor-pointer border-t border-[#2a2a35] hover:bg-[#2a2a35]/40 dark:hover:bg-gray-600 ${
												selectedInvoiceId === invoice.id
													? "bg-[#2a2a35]/40 dark:bg-gray-600"
													: ""
											}`}
										>
											<td className="px-3 py-2 text-[#f1f1f3] text-sm">
												{invoice.invoiceNumber}
											</td>
											<td className="px-3 py-2 text-[#f1f1f3] text-sm">
												{invoice.customer?.name || "-"}
											</td>
											<td className="px-3 py-2 text-[#9ca3af]">
												{invoice.cashierName || "-"}
											</td>
											<td className="px-3 py-2 text-[#9ca3af]">
												{invoice.repairJobId
													? t("invoices.repairType")
													: invoice.saleId
														? t("invoices.saleType")
														: t("invoices.manualType")}
											</td>
											<td className="px-3 py-2 text-[#9ca3af] whitespace-nowrap">
												{money(invoice.total)}
											</td>
											<td className="px-3 py-2">
												<StatusBadge
													textsize={"text-lg!"}
													value={invoicestatus(invoice.status, t)}
												/>
											</td>
											<td className="px-3 py-2 text-[#9ca3af]">
												{safeDateLabel(invoice.createdAt)}
											</td>
											{/** biome-ignore lint/a11y/useKeyWithClickEvents: silent */}
											<td
												className="px-3 py-2"
												onClick={(event) => event.stopPropagation()}
											>
												<div className="flex gap-1 justify-end">
													{invoice.status !== "PAID" &&
														invoice.status !== "VOID" && (
															<button
																type="button"
																onClick={() => {
																	void runTask(async () => {
																		await api.invoices.updateStatus(
																			invoice.id,
																			"PAID",
																		);
																		await Promise.all([
																			selectedInvoiceId === invoice.id
																				? loadInvoiceDetail(invoice.id)
																				: Promise.resolve(),
																			loadInvoices(),
																			refreshBootstrap(),
																			loadReports(),
																		]);
																	}, t("invoices.invoiceStatusUpdated"));
																}}
																className="rounded border bg-green-500/80 text-white border-green-700 px-2 py-1 text-sm!"
															>
																{t("common.receiptToPaid")}
															</button>
														)}

													{canIssueRefund &&
													(invoice.saleId || invoice.repairJobId) ? (
														<button
															type="button"
															onClick={() => {
																handleRefundInvoice(invoice);
															}}
															disabled={invoice.status === "VOID"}
															className="rounded border bg-yellow-400/50 text-black dark:text-white border-yellow-600 px-2 py-1 text-sm! disabled:cursor-not-allowed disabled:opacity-50"
														>
															{t("common.refund")}
														</button>
													) : null}

													<button
														type="button"
														onClick={() =>
															void runTask(
																() =>
																	api.invoices.print(invoice.id, uiLanguage),
																t("sales.receiptSentToPrinter"),
															)
														}
														className="rounded border border-[#2a2a35] bg-main text-white px-2 py-1 text-[10px]"
													>
														{/* {t("invoices.reprint")} */}
														<Printer size={18} />
													</button>
													<button
														type="button"
														onClick={() => {
															if (
																!window.confirm(
																	`${t("invoices.deleteInvoiceConfirm")} ${invoice.invoiceNumber}?`,
																)
															) {
																return;
															}
															void runTask(async () => {
																await api.invoices.delete(invoice.id);
																if (selectedInvoiceId === invoice.id) {
																	setSelectedInvoiceId(null);
																	setSelectedInvoice(null);
																}
																await Promise.all([
																	loadInvoices(),
																	refreshBootstrap(),
																]);
															}, t("invoices.invoiceDeleted"));
														}}
														className="rounded border border-[#ef4444]/50 px-2 py-1 text-[10px] text-white bg-red-600"
													>
														<Trash2 size={18} />
													</button>
												</div>
											</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
						<Pager
							page={invoices.page}
							totalPages={invoices.totalPages}
							onPageChange={(nextPage) =>
								setInvoiceQuery((prev: any) => ({ ...prev, page: nextPage }))
							}
						/>
					</div>
					<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
						<h3 className="mb-2 text-3xl font-normal text-[#f1f1f3]">
							{t("invoices.invoiceDetail")}
						</h3>
						{selectedInvoice ? (
							<div className="space-y-4 text-2xl">
								<p className="text-[#f1f1f3] font-extrabold text-4xl">
									{selectedInvoice.invoiceNumber}
								</p>
								<p className="text-[#9ca3af]">
									{t("common.customer")}: {selectedInvoice.customer?.name}
								</p>
								<p className="text-[#9ca3af]">
									{t("invoices.cashier")}: {selectedInvoice.cashierName || "-"}
								</p>
								<p className="text-[#9ca3af]">
									{t("common.total")}:{" "}
									<span className="text-indigo-600 dark:text-yellow-400 font-extrabold">
										{money(selectedInvoice.total)}
									</span>
								</p>
								<p className="text-[#9ca3af]">
									{t("invoices.due")}:{" "}
									<span className="text-indigo-600 dark:text-yellow-400 font-extrabold">
										{money(selectedInvoice.amountDue)}
									</span>
								</p>
								<p className="text-[#9ca3af]">
									{t("invoices.dueDate")}:{" "}
									{safeDateLabel(selectedInvoice.dueDate)}
								</p>
								{selectedInvoice?.repairJob && (
									<p className="text-[#9ca3af]">
										{`${t("repair.code")}: `}
										<span className="text-lg! text-main font-bold">
											{selectedInvoice?.repairJob?.ticketNumber}
										</span>
										<button
											className="float-left rounded-md border border-[#2a2a35] px-4 py-2 text-sm! text-white bg-main flex gap-1 justify-center items-center"
											type="button"
											onClick={() =>
												openRepairDetail(selectedInvoice?.repairJob?.id)
											}
										>
											{t("customers.openRepairJob")}
											<Wrench className="size-4" />
										</button>
									</p>
								)}

								{selectedInvoice?.sale?.items?.length > 0 && (
									<div className="mt-4 border-t border-[#2a2a35] pt-4">
										<h4 className="text-lg text-[#f1f1f3] mb-2 font-medium">
											{t("invoices.invoiceDetail")} {t("sales.items")}
										</h4>
										<ul className="text-sm text-[#9ca3af] space-y-2 min-h-10 max-h-40 overflow-y-auto pr-2 custom-scrollbar">
											{selectedInvoice?.sale?.items?.map((item: any) => (
												<li
													key={item.id}
													className="flex justify-between border-b dark:border-gray-400/20 border-gray-400/50 pb-1 pb-1 last:border-0 last:pb-0"
												>
													<div className="flex flex-col max-w-[70%]">
														<span
															className="text-[#f1f1f3] truncate"
															title={item.inventoryItem?.name || "-"}
														>
															{item.inventoryItem?.name || "-"}
														</span>
														<span className="text-xs">
															{item.quantity} x {money(item.unitPrice)}
														</span>
													</div>
													<span className="text-[#f1f1f3] font-medium self-center">
														{money(item.subtotal)}
													</span>
												</li>
											))}
										</ul>
									</div>
								)}

								{selectedInvoice.repairJob?.parts?.length > 0 && (
									<div className="mt-4 border-t border-[#2a2a35] pt-4">
										<h4 className="text-lg text-[#f1f1f3] mb-2 font-medium">
											{t("repairDetail.partsUsed") || "Parts"}
										</h4>
										<ul className="text-sm text-[#9ca3af] space-y-2 min-h-25 max-h-60 overflow-y-auto pr-2 custom-scrollbar">
											<li
												key={selectedInvoice.repairJob?.laborCost}
												className="flex justify-between border-b dark:border-gray-400/20 border-gray-400/50 pb-1 last:border-0 last:pb-0"
											>
												<div className="flex flex-col max-w-[70%]">
													<span
														className="text-[#f1f1f3] truncate"
														title={t("repairDetail.labor")}
													>
														{t("repairDetail.labor")}
													</span>
													<span className="text-xs">
														{money(
															Number(selectedInvoice.repairJob?.laborCost),
														)}
													</span>
												</div>
												<span className="text-[#f1f1f3] font-medium self-center">
													{money(Number(selectedInvoice.repairJob?.laborCost))}
												</span>
											</li>

											{selectedInvoice.repairJob.parts.map((part: any) => (
												<li
													key={part.id}
													className="flex justify-between border-b dark:border-gray-400/20 border-gray-400/50 pb-1 last:border-0 last:pb-0"
												>
													<div className="flex flex-col max-w-[70%]">
														<span
															className="text-[#f1f1f3] truncate"
															title={
																part.partName || part.inventoryItem?.name || "-"
															}
														>
															{part.partName || part.inventoryItem?.name || "-"}
														</span>
														<span className="text-xs">
															{part.quantity} x {money(part.unitCost)}
														</span>
													</div>
													<span className="text-[#f1f1f3] font-medium self-center">
														{money(
															Number(part.unitCost || 0) *
																Number(part.quantity || 1),
														)}
													</span>
												</li>
											))}
										</ul>
									</div>
								)}

								<label className="flex flex-col gap-1 text-sm text-[#9ca3af]">
									<span className="text-md!">{t("common.status")}</span>
									<select
										aria-label={t("common.status")}
										value={selectedInvoice.status}
										onChange={(event) =>
											void runTask(async () => {
												await api.invoices.updateStatus(
													selectedInvoice.id,
													event.target.value,
												);
												await Promise.all([
													loadInvoiceDetail(selectedInvoice.id),
													loadInvoices(),
													refreshBootstrap(),
													loadReports(),
												]);
											}, t("invoices.invoiceStatusUpdated"))
										}
										className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1 text-lg!"
									>
										{bootstrap.enums.invoiceStatus.map((status: string) => (
											<option key={status} value={status}>
												{invoicestatus(status, t)}
											</option>
										))}
									</select>
								</label>
								<div className="flex gap-2 pt-1 justify-center pt-10">
									<button
										type="button"
										onClick={() => openEditInvoiceModal(selectedInvoice)}
										className="rounded bg-main/50 border-main text-white border border-[#2a2a35] px-2 py-1 flex flex-col justify-center items-center text-md!"
									>
										<Edit className="size-5" />
										{t("invoices.editInvoice")}
									</button>
									<button
										type="button"
										onClick={() =>
											void runTask(
												() =>
													api.invoices
														.generatePdf(selectedInvoice.id, uiLanguage)
														.then(() => undefined),
												t("invoices.invoicePdfGenerated"),
											)
										}
										className="rounded bg-main/50 border-main text-white border border-[#2a2a35] px-2 py-1 flex flex-col justify-center items-center text-md!"
									>
										<File className="size-5" />
										{t("invoices.generatePdf")}
									</button>
									<button
										type="button"
										onClick={() =>
											void runTask(
												() =>
													api.invoices.print(selectedInvoice.id, uiLanguage),
												t("sales.receiptSentToPrinter"),
											)
										}
										className="rounded bg-main/50 border-main text-white border border-[#2a2a35] px-2 py-1 flex flex-col justify-center items-center text-md!"
									>
										<PrinterIcon />
										{t("invoices.reprint")}
									</button>
									{canIssueRefund &&
									(selectedInvoice.saleId || selectedInvoice.repairJobId) ? (
										<button
											type="button"
											onClick={() => {
												handleRefundInvoice(selectedInvoice);
											}}
											disabled={selectedInvoice.status === "VOID"}
											className="rounded border bg-yellow-400/40 border-yellow-500 px-5 py-1 disabled:cursor-not-allowed disabled:opacity-50 flex flex-col justify-center items-center text-md!"
										>
											<X className="size-6" />
											{t("common.refund")}
										</button>
									) : null}
									<button
										type="button"
										onClick={() => {
											if (
												!window.confirm(
													`${t("invoices.deleteInvoiceConfirm")} ${selectedInvoice.invoiceNumber}?`,
												)
											) {
												return;
											}
											void runTask(async () => {
												await api.invoices.delete(selectedInvoice.id);
												setSelectedInvoiceId(null);
												setSelectedInvoice(null);
												await Promise.all([
													loadInvoices(),
													refreshBootstrap(),
													loadReports(),
												]);
											}, t("invoices.invoiceDeleted"));
										}}
										className="rounded border bg-red-400/80 text-white border-red-800 px-5 py-1 text-[11px] flex flex-col justify-center items-center text-md!"
									>
										<Trash2 className="size-5" />
										{t("common.delete")}
									</button>
								</div>
							</div>
						) : (
							<p className="text-xs text-[#6b7280]">
								{t("invoices.selectInvoiceRow")}
							</p>
						)}
					</div>
				</div>
			</div>
			<Modal
				title={t("common.refund")}
				open={isRefundPinModalOpen}
				onClose={() => closeRefundPinModal("cancelled")}
			>
				<div className="space-y-3">
					<p className="text-lg text-black dark:text-white">
						{t("invoices.refundPinPrompt")}
					</p>
					<label className="space-y-1">
						<span className="text-md text-[#9ca3af]">PIN</span>
						<input
							type="password"
							inputMode="numeric"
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
					<div className="flex justify-end gap-2 pt-10">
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
				open={isRefundDetailModalOpen}
				onClose={() => closeRefundDetailModal("cancelled")}
			>
				<div className="space-y-3">
					<label className="space-y-1 pb-10">
						<span className="text-lg text-[#9ca3af]">
							{t("invoices.refundAmountPrompt")}
						</span>
						<input
							type="number"
							step="0.01"
							max={refundMaxAmount}
							value={refundAmountValue}
							onChange={(event) => setRefundAmountValue(event.target.value)}
							className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
						/>
					</label>
					<label className="space-y-1">
						<span className="text-lg text-[#9ca3af]">
							{t("invoices.refundReasonOptional")}
						</span>
						<input
							type="text"
							value={refundReasonValue}
							onChange={(event) => setRefundReasonValue(event.target.value)}
							onKeyDown={(event) => {
								if (event.key === "Enter") {
									closeRefundDetailModal({
										amount: Number.parseFloat(refundAmountValue),
										reason: refundReasonValue,
									});
								}
							}}
							className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
						/>
					</label>
					<div className="flex justify-end gap-2 pt-10">
						<button
							type="button"
							onClick={() => closeRefundDetailModal("cancelled")}
							className="rounded-md border border-[#2a2a35] px-3 py-1.5 text-xs"
						>
							{t("common.cancel")}
						</button>
						<button
							type="button"
							onClick={() => {
								closeRefundDetailModal({
									amount: Number.parseFloat(refundAmountValue),
									reason: refundReasonValue,
								});
							}}
							className="rounded-md bg-[#6366f1] px-3 py-1.5 text-xs font-medium text-white"
						>
							{t("common.save")}
						</button>
					</div>
				</div>
			</Modal>
		</>
	);
}

export default memo(InvoicesPage);
