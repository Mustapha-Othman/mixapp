import { memo } from "react";
import { useShallow } from "zustand/react/shallow";
import Pager from "../components/Pager";
import StatusBadge from "../components/StatusBadge";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useOperationsStore } from "../stores/operationsStore";

function InvoicesPage() {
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
		safeDateLabel,
		openEditInvoiceModal,
		runTask,
		api,
		loadInvoices,
		refreshBootstrap,
		loadInvoiceDetail,
	} = useAppActionsStore(
		useShallow((state) => ({
			openCreateInvoiceModal: state.actions.openCreateInvoiceModal,
			money: state.actions.money,
			safeDateLabel: state.actions.safeDateLabel,
			openEditInvoiceModal: state.actions.openEditInvoiceModal,
			runTask: state.actions.runTask,
			api: state.actions.api,
			loadInvoices: state.actions.loadInvoices,
			refreshBootstrap: state.actions.refreshBootstrap,
			loadInvoiceDetail: state.actions.loadInvoiceDetail,
		})),
	);

	if (!bootstrap) {
		return null;
	}

	return (
		<div className="space-y-4 animate-page">
			<div className="flex flex-wrap items-center gap-2">
				<select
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
					<option value="">All statuses</option>
					{bootstrap.enums.invoiceStatus.map((status: string) => (
						<option key={status} value={status}>
							{status}
						</option>
					))}
				</select>
				<select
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
					<option value="">All types</option>
					<option value="repair">Repair</option>
					<option value="sale">Sale</option>
				</select>
				<input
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
				<input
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
				<button
					type="button"
					onClick={openCreateInvoiceModal}
					className="ml-auto rounded-md bg-[#6366f1] px-3 py-1.5 text-xs font-medium text-white"
				>
					Create Invoice
				</button>
			</div>
			<div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
				<div className="overflow-hidden rounded-xl border border-[#2a2a35] bg-[#1a1a1f] xl:col-span-2">
					<div className="max-h-[65vh] overflow-auto">
						<table className="w-full text-left text-xs">
							<thead className="bg-[#0f0f10] text-[#9ca3af]">
								<tr>
									<th className="px-3 py-2">Invoice#</th>
									<th className="px-3 py-2">Customer</th>
									<th className="px-3 py-2">Cashier</th>
									<th className="px-3 py-2">Type</th>
									<th className="px-3 py-2">Total</th>
									<th className="px-3 py-2">Status</th>
									<th className="px-3 py-2">Date</th>
									<th className="px-3 py-2">Due Date</th>
									<th className="px-3 py-2">Actions</th>
								</tr>
							</thead>
							<tbody>
								{invoices.rows.map((invoice: any) => (
									<tr
										key={invoice.id}
										onClick={() => setSelectedInvoiceId(invoice.id)}
										className="cursor-pointer border-t border-[#2a2a35] hover:bg-[#2a2a35]/40"
									>
										<td className="px-3 py-2 text-[#f1f1f3]">
											{invoice.invoiceNumber}
										</td>
										<td className="px-3 py-2 text-[#f1f1f3]">
											{invoice.customer?.name || "-"}
										</td>
										<td className="px-3 py-2 text-[#9ca3af]">
											{invoice.cashierName || "-"}
										</td>
										<td className="px-3 py-2 text-[#9ca3af]">
											{invoice.repairJobId
												? "Repair"
												: invoice.saleId
													? "Sale"
													: "Manual"}
										</td>
										<td className="px-3 py-2 text-[#9ca3af]">
											{money(invoice.total)}
										</td>
										<td className="px-3 py-2">
											<StatusBadge value={invoice.status} />
										</td>
										<td className="px-3 py-2 text-[#9ca3af]">
											{safeDateLabel(invoice.createdAt)}
										</td>
										<td className="px-3 py-2 text-[#9ca3af]">
											{safeDateLabel(invoice.dueDate)}
										</td>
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
													Edit
												</button>
												<button
													type="button"
													onClick={() =>
														void runTask(
															() =>
																api.invoices
																	.generatePdf(invoice.id)
																	.then(() => undefined),
															"Invoice PDF generated.",
														)
													}
													className="rounded border border-[#2a2a35] px-2 py-1 text-[10px]"
												>
													PDF
												</button>
												<button
													type="button"
													onClick={() => {
														if (
															!window.confirm(
																`Delete invoice ${invoice.invoiceNumber}?`,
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
														}, "Invoice deleted.");
													}}
													className="rounded border border-[#ef4444]/50 px-2 py-1 text-[10px] text-[#ef4444]"
												>
													Delete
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
					<h3 className="mb-2 text-4xl font-semibold text-[#f1f1f3]">
						Invoice Detail
					</h3>
					{selectedInvoice ? (
						<div className="space-y-2 text-2xl">
							<p className="text-[#f1f1f3]">{selectedInvoice.invoiceNumber}</p>
							<p className="text-[#9ca3af]">
								Customer: {selectedInvoice.customer?.name}
							</p>
							<p className="text-[#9ca3af]">
								Cashier: {selectedInvoice.cashierName || "-"}
							</p>
							<p className="text-[#9ca3af]">
								Total: {money(selectedInvoice.total)}
							</p>
							<p className="text-[#9ca3af]">
								Due: {money(selectedInvoice.amountDue)}
							</p>
							<select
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
										]);
									}, "Invoice status updated.")
								}
								className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
							>
								{bootstrap.enums.invoiceStatus.map((status: string) => (
									<option key={status} value={status}>
										{status}
									</option>
								))}
							</select>
							<div className="flex gap-2 pt-1">
								<button
									type="button"
									onClick={() => openEditInvoiceModal(selectedInvoice)}
									className="rounded border border-[#2a2a35] px-2 py-1 text-[11px]"
								>
									Edit Invoice
								</button>
								<button
									type="button"
									onClick={() =>
										void runTask(
											() =>
												api.invoices
													.generatePdf(selectedInvoice.id)
													.then(() => undefined),
											"Invoice PDF generated.",
										)
									}
									className="rounded border border-[#2a2a35] px-2 py-1 text-[11px]"
								>
									Generate PDF
								</button>
								<button
									type="button"
									onClick={() => {
										if (
											!window.confirm(
												`Delete invoice ${selectedInvoice.invoiceNumber}?`,
											)
										) {
											return;
										}
										void runTask(async () => {
											await api.invoices.delete(selectedInvoice.id);
											setSelectedInvoiceId(null);
											setSelectedInvoice(null);
											await Promise.all([loadInvoices(), refreshBootstrap()]);
										}, "Invoice deleted.");
									}}
									className="rounded border border-[#ef4444]/50 px-2 py-1 text-[11px] text-[#ef4444]"
								>
									Delete
								</button>
							</div>
						</div>
					) : (
						<p className="text-xs text-[#6b7280]">Select an invoice row.</p>
					)}
				</div>
			</div>
		</div>
	);
}

export default memo(InvoicesPage);
