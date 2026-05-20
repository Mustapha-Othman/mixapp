import { Trash2, User, UserPen, UserPlus2, UserRoundX } from "lucide-react";
import { memo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useShallow } from "zustand/react/shallow";
import { cn } from "../../lib/utils";
import Modal from "../components/Modal";
import Pager from "../components/Pager";
import { useLang } from "../hooks/useLang";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useCustomerStore } from "../stores/customerStore";
import { useOperationsStore } from "../stores/operationsStore";

function CustomersPage() {
	const { t, uiLanguage } = useLang();
	const navigate = useNavigate();
	const {
		setCustomerQuery,
		customers,
		selectedCustomerId,
		setSelectedCustomerId,
		selectedCustomer,
		setSelectedCustomer,
	} = useCustomerStore(
		useShallow((state) => ({
			setCustomerQuery: state.setCustomerQuery,
			customers: state.customers,
			selectedCustomerId: state.selectedCustomerId,
			setSelectedCustomerId: state.setSelectedCustomerId,
			selectedCustomer: state.selectedCustomer,
			setSelectedCustomer: state.setSelectedCustomer,
		})),
	);

	const {
		openCreateCustomerModal,
		setSort,
		money,
		safeDateLabel,
		openEditCustomerModal,
		openRepairDetail,
		runTask,
		api,
		addToast,
		loadCustomers,
		loadRepairs,
		loadInvoices,
		refreshBootstrap,
		isAdmin,
	} = useAppActionsStore(
		useShallow((state) => ({
			openCreateCustomerModal: state.actions.openCreateCustomerModal,
			setSort: state.actions.setSort,
			money: state.actions.money,
			safeDateLabel: state.actions.safeDateLabel,
			openEditCustomerModal: state.actions.openEditCustomerModal,
			openRepairDetail: state.actions.openRepairDetail,
			runTask: state.actions.runTask,
			api: state.actions.api,
			addToast: state.actions.addToast,
			loadCustomers: state.actions.loadCustomers,
			loadRepairs: state.actions.loadRepairs,
			loadInvoices: state.actions.loadInvoices,
			refreshBootstrap: state.actions.refreshBootstrap,
			isAdmin: state.actions.isAdmin,
		})),
	);
	const { bootstrap, setSelectedInvoiceId, setSelectedInvoice } =
		useOperationsStore(
			useShallow((state) => ({
				bootstrap: state.bootstrap,
				setSelectedInvoiceId: state.setSelectedInvoiceId,
				setSelectedInvoice: state.setSelectedInvoice,
			})),
		);
	const whatsAppEnabled = Boolean(bootstrap?.settings?.whatsappEnabled);
	const openInvoiceDetail = (invoiceId: number | null | undefined) => {
		if (!invoiceId) {
			return;
		}
		setSelectedInvoiceId(invoiceId);
		setSelectedInvoice(null);
		navigate("/invoices");
	};

	const [isBroadcastModalOpen, setIsBroadcastModalOpen] = useState(false);
	const [broadcastMessageDraft, setBroadcastMessageDraft] = useState("");
	const [broadcastOnlyOptedIn, setBroadcastOnlyOptedIn] = useState(true);

	const handleOpenBroadcastModal = () => {
		setBroadcastMessageDraft(
			"Dear customer, this is a service update from our repair center.",
		);
		setBroadcastOnlyOptedIn(true);
		setIsBroadcastModalOpen(true);
	};

	const handleSendBroadcast = () => {
		if (!broadcastMessageDraft?.trim()) {
			return;
		}
		setIsBroadcastModalOpen(false);
		void runTask(async () => {
			const result = await api.whatsapp.sendBroadcast({
				message: broadcastMessageDraft.trim(),
				onlyOptedIn: broadcastOnlyOptedIn,
			});
			if (!result || result.total < 1) {
				throw new Error("No customers matched the broadcast filters.");
			}
			if (result.sent < 1) {
				const firstFailure = result.results.find(
					(row: any) => row.status === "failed" && row.reason,
				);
				throw new Error(
					firstFailure?.reason ||
						`Broadcast failed for all ${result.total} customers.`,
				);
			}
			if (result.failed > 0) {
				addToast(
					"error",
					`Broadcast partial: ${result.sent} sent, ${result.failed} failed.`,
				);
			} else {
				addToast("success", `Broadcast sent to ${result.sent} customers.`);
			}
		});
	};

	const [isWhatsAppModalOpen, setIsWhatsAppModalOpen] = useState(false);
	const [whatsAppMessageDraft, setWhatsAppMessageDraft] = useState("");
	const customerOutstandingDebit = Math.max(
		0,
		Number(selectedCustomer?.outstandingDebit || 0),
	);

	const handleOpenWhatsAppModal = () => {
		setWhatsAppMessageDraft(
			`Hello ${selectedCustomer?.name || "customer"}, this is an update from our repair center.`,
		);
		setIsWhatsAppModalOpen(true);
	};

	const handleSendWhatsApp = () => {
		if (!whatsAppMessageDraft?.trim()) {
			return;
		}
		setIsWhatsAppModalOpen(false);
		void runTask(
			() =>
				api.whatsapp.sendCustomerMessage({
					customerId: selectedCustomer?.id,
					message: whatsAppMessageDraft.trim(),
				}),
			"WhatsApp message sent",
		);
	};

	return (
		<div className="space-y-4 animate-page">
			<div className={cn("flex gap-2 justify-start")}>
				{isAdmin && whatsAppEnabled ? (
					<button
						type="button"
						onClick={handleOpenBroadcastModal}
						className="rounded-xl border border-[#2a2a35] px-5 py-2 text-xs font-medium text-[#f1f1f3]"
					>
						Broadcast WhatsApp
					</button>
				) : null}
				<button
					type="button"
					onClick={openCreateCustomerModal}
					className="rounded-lg drop-shadow-md bg-green-600 px-3 py-1.5 text-md! flex items-center justify-center font-bold text-white gap-1"
				>
					<UserPlus2 />
					{t("new.customer")}
				</button>
			</div>
			<div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
				<div className="overflow-hidden rounded-xl border border-[#2a2a35] bg-[#1a1a1f] xl:col-span-2">
					<div className="max-h-[68vh] overflow-auto">
						<table className="w-full">
							<thead
								className={cn(
									"bg-[#0f0f10] text-lg! text-[#9ca3af] sticky top-0 p-5!",
									uiLanguage === "ar" ? "text-right" : "text-left",
								)}
							>
								<tr>
									<th className="px-3 py-2">
										<button
											type="button"
											onClick={() => setSort(setCustomerQuery, "name")}
										>
											{t("common.name")}
										</button>
									</th>
									<th className="px-3 py-2">{t("common.phone")}</th>
									{whatsAppEnabled ? (
										<th className="px-3 py-2">WhatsApp</th>
									) : null}
									<th className="px-3 py-2">{t("customers.totalRepairs")}</th>
									<th className="px-3 py-2">{t("customers.totalInvoices")}</th>
									<th className="px-3 py-2">{t("customers.totalSpent")}</th>
									<th className="px-3 py-2">
										{t("customers.outstandingdebit")}
									</th>
									<th className="px-3 py-2">{t("customers.lastVisit")}</th>
									<th className="px-3 py-2">{t("common.actions")}</th>
								</tr>
							</thead>
							<tbody
								className={cn(
									"",
									uiLanguage === "ar" ? "text-right" : "text-left",
								)}
							>
								{customers.rows.map((customer: any) => (
									<tr
										key={customer.id}
										onClick={() => setSelectedCustomerId(customer.id)}
										className={cn(
											"cursor-pointer border-t border-[#2a2a35] hover:bg-[#2a2a35]/40 dark:hover:bg-gray-600",
											selectedCustomerId === customer.id
												? "bg-[#2a2a35]/40 dark:bg-gray-600"
												: "",
										)}
									>
										<td className="px-3 py-2 text-[#f1f1f3] text-sm whitespace-nowrap">
											{customer.name}
										</td>
										<td className="px-3 py-2 text-[#f1f1f3] ltr! whitespace-nowrap">
											<span dir="ltr" className="ltr!">
												{customer.phone}
											</span>
										</td>
										{whatsAppEnabled ? (
											<td className="px-3 py-2 text-[#9ca3af]">
												{customer.whatsappOptIn ? "Opted in" : "Opted out"}
											</td>
										) : null}
										<td className="px-3 py-2 text-[#9ca3af]">
											{customer.totalRepairs || 0}
										</td>
										<td className="px-3 py-2 text-[#9ca3af] ">
											{customer.totalInvoices || 0}
										</td>
										<td className="px-3 py-2 text-main dark:text-yellow-500 text-lg font-bold ">
											{money(customer.totalSpent || 0)}
										</td>
										<td className="px-3 py-2 text-red-400  text-lg font-bold">
											{money(customer.outstandingDebit || 0)}
										</td>
										<td className="px-3 py-2 text-[#9ca3af] text-nowrap text-sm">
											{safeDateLabel(customer.lastVisit)}
										</td>
										<td className="px-3 py-2">
											<div className="flex gap-1">
												<button
													type="button"
													onClick={(event) => {
														event.stopPropagation();
														openEditCustomerModal(customer);
													}}
													className="rounded border bg-main text-white px-2 py-1 text-sm!"
												>
													{t("common.edit")}
												</button>
												<button
													type="button"
													onClick={(event) => {
														event.stopPropagation();
														if (
															!window.confirm(
																`${t("customers.deleteCustomerConfirm")} "${customer.name}"?`,
															)
														) {
															return;
														}
														void runTask(async () => {
															await api.customers.delete(customer.id);
															if (selectedCustomerId === customer.id) {
																setSelectedCustomerId(null);
																setSelectedCustomer(null);
															}
															await Promise.all([
																loadCustomers(),
																loadRepairs(),
																loadInvoices(),
																refreshBootstrap(),
															]);
														}, t("customers.customerDeleted"));
													}}
													className="rounded border  px-2 py-1 text-sm! bg-rose-600 text-white border-rose-900"
												>
													{/* {t("common.delete")} */}
													<Trash2 className="size-4" />
												</button>
											</div>
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
					<Pager
						page={customers.page}
						totalPages={customers.totalPages}
						onPageChange={(nextPage) =>
							setCustomerQuery((prev: any) => ({ ...prev, page: nextPage }))
						}
					/>
				</div>
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<h3 className="mb-2 text-lg font-semibold text-[#f1f1f3]">
						{t("customers.customerProfile")}
					</h3>
					{selectedCustomer ? (
						<div className="space-y-2 text-xs">
							<div className="rounded-xl border flex flex-row border-[#2a2a35] bg-[#0f0f10] p-3 items-center">
								<div className="flex-1 text-md">
									<p className="text-main dark:text-yellow-400 font-bold text-2xl">
										{selectedCustomer.name}
									</p>
									<p className="text-black dark:text-white  text-lg font-bold">
										{selectedCustomer.phone}
									</p>
									{whatsAppEnabled ? (
										<p className="text-[#9ca3af]">
											WA:{" "}
											{selectedCustomer.whatsappNumber ||
												selectedCustomer.phone}
										</p>
									) : null}
									{whatsAppEnabled ? (
										<p className="text-[#9ca3af]">
											{selectedCustomer.whatsappOptIn
												? "Opted in for WhatsApp alerts"
												: "Not opted in for WhatsApp alerts"}
										</p>
									) : null}
									<p className="text-[#9ca3af]">
										{selectedCustomer.email || "-"}
									</p>
									<p className="text-[#9ca3af]">
										{selectedCustomer.address || "-"}
									</p>
									<p className="text-[#9ca3af]">
										{t("customers.totalRepairs")}:{" "}
										<span className="dark:text-white text-black font-bold">
											{selectedCustomer.totalRepairs ||
												selectedCustomer.repairs?.length ||
												0}
										</span>{" "}
										• {t("customers.totalInvoices")}:{" "}
										<span className="dark:text-white text-black font-bold">
											{selectedCustomer.totalInvoices || 0}
										</span>
									</p>
									<div className="flex gap-2 mt-2">
										<button
											type="button"
											onClick={() => openEditCustomerModal(selectedCustomer)}
											className="rounded border flex gap-2 items-center justify-center border-[#2a2a35] px-2 py-1 text-[11px]"
										>
											<UserPen />
											{t("customers.editCustomer")}
										</button>
										{whatsAppEnabled ? (
											<button
												type="button"
												onClick={handleOpenWhatsAppModal}
												className="rounded border flex gap-2 items-center justify-center border-[#2a2a35] px-2 py-1 text-[11px]"
											>
												WhatsApp
											</button>
										) : null}
										<button
											type="button"
											onClick={() => {
												if (
													!window.confirm(
														`${t("customers.deleteCustomerConfirm")} "${selectedCustomer.name}"?`,
													)
												) {
													return;
												}
												void runTask(async () => {
													await api.customers.delete(selectedCustomer.id);
													setSelectedCustomerId(null);
													setSelectedCustomer(null);
													await Promise.all([
														loadCustomers(),
														loadRepairs(),
														loadInvoices(),
														refreshBootstrap(),
													]);
												}, t("customers.customerDeleted"));
											}}
											className="rounded border border-[#ef4444]/50 px-2 py-1 text-[11px] text-[#ef4444] flex gap-2 items-center justify-center"
										>
											<UserRoundX />
											{t("customers.deleteCustomer")}
										</button>
									</div>
								</div>
								<div className="size-40 rounded-full bg-white dark:bg-main-black flex justify-center items-center border-gray-200 border dark:border-gray-800">
									<User className="size-30 dark:text-black/70 dark:fill-main fill-gray-500" />
								</div>
							</div>
							<div>
								<p className="mb-1 font-medium text-[#f1f1f3] text-xl">
									{t("customers.repairHistory")}
								</p>
								<div className="max-h-32 space-y-1 overflow-auto">
									{selectedCustomer.repairs?.map((repair: any) => (
										<div
											key={repair.id}
											className="rounded border border-[#2a2a35] bg-[#0f0f10] p-2"
										>
											<div className="flex items-center justify-between gap-2">
												<p className="text-lg text-[#f1f1f3]">
													{repair.ticketNumber} • {repair.status}
													{repair.invoice?.invoiceNumber
														? ` • ${repair.invoice.invoiceNumber}`
														: ""}
												</p>
												<div className="flex items-center gap-1">
													<button
														type="button"
														onClick={() => openRepairDetail(repair.id)}
														className="rounded border border-[#2a2a35] px-2 py-1 text-[10px] text-[#f1f1f3]"
													>
														{t("customers.openRepairJob")}
													</button>
													{repair.invoice?.id ? (
														<button
															type="button"
															onClick={() =>
																openInvoiceDetail(repair.invoice.id)
															}
															className="rounded border border-[#2a2a35] px-2 py-1 text-[10px] text-[#f1f1f3]"
														>
															{t("customers.openInvoice")}
														</button>
													) : null}
												</div>
											</div>
										</div>
									))}
								</div>
							</div>
							<div>
								<p className="mb-1 font-medium text-[#f1f1f3] text-xl">
									{t("customers.purchaseHistory")}
								</p>
								<div className="max-h-32 space-y-1 overflow-auto">
									{selectedCustomer.sales?.map((sale: any) => (
										<div
											key={sale.id}
											className="rounded border border-[#2a2a35] bg-[#0f0f10] p-2"
										>
											<div className="flex items-center justify-between gap-2">
												<p className="text-lg text-[#f1f1f3]">
													{sale.saleNumber} •{" "}
													<span className="text-main dark:text-yellow-400">
														{money(sale.finalAmount)}
													</span>
													{sale.invoice?.invoiceNumber
														? ` • ${sale.invoice.invoiceNumber}`
														: ""}
												</p>
												{sale.invoice?.id ? (
													<button
														type="button"
														onClick={() => openInvoiceDetail(sale.invoice.id)}
														className="rounded border border-[#2a2a35] px-2 py-1 text-[10px] text-[#f1f1f3]"
													>
														{t("customers.openInvoice")}
													</button>
												) : null}
											</div>
										</div>
									))}
								</div>
							</div>
							<p className="text-[#f1f1f3] text-lg py-3">
								{t("customers.lifetimeSpend")}:{" "}
								<span className="text-green-600 font-bold">
									{money(selectedCustomer.totalSpent || 0)}
								</span>
							</p>
							<p className="text-[#9ca3af] text-lg">
								{t("customers.outstandingdebit")}:{" "}
								<span className="text-[#ef4444] font-bold">
									{money(customerOutstandingDebit)}
								</span>
							</p>
							<p className="text-[#9ca3af] text-lg">
								{t("customers.loyaltyPoints")}:{" "}
								<span className="dark:text-white text-black font-bold">
									{selectedCustomer.loyaltyPoints || 0}
								</span>
							</p>
						</div>
					) : (
						<p className="text-xs text-[#6b7280]">
							{t("customers.selectCustomerRow")}
						</p>
					)}
				</div>
			</div>
			<Modal
				title="Broadcast WhatsApp message"
				open={isBroadcastModalOpen}
				onClose={() => setIsBroadcastModalOpen(false)}
			>
				<div className="space-y-3">
					<label className="space-y-1">
						<span className="text-[11px] text-[#9ca3af]">Message</span>
						<textarea
							value={broadcastMessageDraft}
							onChange={(event) => setBroadcastMessageDraft(event.target.value)}
							className="h-32 w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							placeholder="Enter broadcast message"
						/>
					</label>
					<label className="flex items-center gap-2">
						<input
							type="checkbox"
							checked={broadcastOnlyOptedIn}
							onChange={(event) =>
								setBroadcastOnlyOptedIn(event.target.checked)
							}
							className="rounded border-[#2a2a35] bg-[#0f0f10]"
						/>
						<span className="text-sm text-[#9ca3af]">
							Send only to opted-in customers
						</span>
					</label>
					<div className="flex justify-end gap-2">
						<button
							type="button"
							onClick={() => setIsBroadcastModalOpen(false)}
							className="rounded-md border border-[#2a2a35] px-3 py-1.5 text-xs"
						>
							{t("common.cancel")}
						</button>
						<button
							type="button"
							onClick={handleSendBroadcast}
							disabled={!broadcastMessageDraft.trim()}
							className="rounded-md bg-[#6366f1] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
						>
							Send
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

export default memo(CustomersPage);
