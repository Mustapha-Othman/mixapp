import { Printer, Trash, Trash2, Trash2Icon, TrashIcon } from "lucide-react";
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

	if (!bootstrap) {
		return null;
	}
	const canIssueRefund =
		currentUser?.role === "ADMIN" || currentUser?.role === "CASHIER";

	const fromDateLabel = `${t("common.date")} (From)`;
	const toDateLabel = `${t("common.date")} (To)`;
	const [isRefundPinModalOpen, setIsRefundPinModalOpen] = useState(false);
	const [refundPinValue, setRefundPinValue] = useState("");
	const [refundPinError, setRefundPinError] = useState("");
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
	const askRefundAmount = (maxAmount: number) => {
		const rawValue = window.prompt(
			t("invoices.refundAmountPrompt"),
			`${maxAmount.toFixed(2)}`,
		);
		if (rawValue === null) {
			return null;
		}
		const parsed = Number.parseFloat(rawValue);
		if (!Number.isFinite(parsed) || parsed <= 0) {
			throw new Error("invoices.refundAmountInvalid");
		}
		if (parsed > maxAmount + 0.0001) {
			throw new Error("invoices.refundAmountExceedsPaid");
		}
		return parsed;
	};
	const handleRefundInvoice = (invoice: any) => {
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
			let refundAmount: number | null = null;
			try {
				refundAmount = askRefundAmount(maxRefundAmount);
			} catch (error) {
				addToast(
					"error",
					error instanceof Error
						? localizeErrorMessage(uiLanguage, error.message)
						: t("validation.operationFailed"),
				);
				return;
			}
			if (refundAmount === null) {
				return;
			}
			const refundReasonInput = window.prompt(
				t("invoices.refundReasonOptional"),
				"",
			);
			if (refundReasonInput === null) {
				return;
			}
			const refundReason = refundReasonInput.trim();
			void runTask(async () => {
				const pin = await requestRefundPinIfRequired();
				if (pin === "cancelled") {
					return { cancelled: true } as const;
				}
				await api.repairs.refund(
					invoice.repairJobId,
					refundAmount,
					refundReason || null,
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
							className="rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1 text-xs"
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
							className="rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1 text-xs"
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
							className="rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1 text-xs"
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
							className="rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1 text-xs"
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
											className="cursor-pointer border-t border-[#2a2a35] hover:bg-[#2a2a35]/40"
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
												<div className="flex gap-1">
													<button
														type="button"
														onClick={() => openEditInvoiceModal(invoice)}
														className="rounded border border-[#2a2a35] px-2 py-1 text-[10px]"
													>
														{t("common.edit")}
													</button>

													{canIssueRefund &&
													(invoice.saleId || invoice.repairJobId) ? (
														<button
															type="button"
															onClick={() => {
																handleRefundInvoice(invoice);
															}}
															disabled={invoice.status === "VOID"}
															className="rounded border border-[#f59e0b]/50 px-2 py-1 text-[10px] text-[#f59e0b] disabled:cursor-not-allowed disabled:opacity-50"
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
														className="rounded border border-[#ef4444]/50 px-2 py-1 text-[10px] text-white bg-red-900"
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
								<label className="flex flex-col gap-1 text-sm text-[#9ca3af]">
									<span>{t("common.status")}</span>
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
										className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
									>
										{bootstrap.enums.invoiceStatus.map((status: string) => (
											<option key={status} value={status}>
												{invoicestatus(status, t)}
											</option>
										))}
									</select>
								</label>
								<div className="flex gap-2 pt-1">
									<button
										type="button"
										onClick={() => openEditInvoiceModal(selectedInvoice)}
										className="rounded border border-[#2a2a35] px-2 py-1 text-[11px]"
									>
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
										className="rounded border border-[#2a2a35] px-2 py-1 text-[11px]"
									>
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
										className="rounded border border-[#2a2a35] px-2 py-1 text-[11px]"
									>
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
											className="rounded border border-[#f59e0b]/50 px-2 py-1 text-[11px] text-[#f59e0b] disabled:cursor-not-allowed disabled:opacity-50"
										>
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
										className="rounded border border-[#ef4444]/50 px-2 py-1 text-[11px] text-[#ef4444]"
									>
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
		</>
	);
}

export default memo(InvoicesPage);
