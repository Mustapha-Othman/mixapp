import { memo } from "react";
import { Plus } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import Pager from "../components/Pager";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useCustomerStore } from "../stores/customerStore";

function CustomersPage() {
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
		runTask,
		api,
		loadCustomers,
		loadRepairs,
		loadInvoices,
		refreshBootstrap,
		t,
	} = useAppActionsStore(
		useShallow((state) => ({
			openCreateCustomerModal: state.actions.openCreateCustomerModal,
			setSort: state.actions.setSort,
			money: state.actions.money,
			safeDateLabel: state.actions.safeDateLabel,
			openEditCustomerModal: state.actions.openEditCustomerModal,
			runTask: state.actions.runTask,
			api: state.actions.api,
			loadCustomers: state.actions.loadCustomers,
			loadRepairs: state.actions.loadRepairs,
			loadInvoices: state.actions.loadInvoices,
			refreshBootstrap: state.actions.refreshBootstrap,
			t: state.actions.t,
		})),
	);

	return (
		<div className="space-y-4 animate-page">
			<div className="flex justify-end">
				<button
					type="button"
					onClick={openCreateCustomerModal}
					className="rounded-xl bg-[#6366f1] px-5 py-2 text-xs font-medium text-white flex items-center gap-2"
				>
					<Plus />
					{t("new.customer")}
				</button>
			</div>
			<div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
				<div className="overflow-hidden rounded-xl border border-[#2a2a35] bg-[#1a1a1f] xl:col-span-2">
					<div className="max-h-[68vh] overflow-auto">
						<table className="w-full text-left text-xs">
							<thead className="bg-[#0f0f10] text-[#9ca3af]">
								<tr>
									<th className="px-3 py-2">
										<button
											type="button"
											onClick={() => setSort(setCustomerQuery, "name")}
										>
											Name
										</button>
									</th>
									<th className="px-3 py-2">Phone</th>
									<th className="px-3 py-2">Email</th>
									<th className="px-3 py-2">Total Repairs</th>
									<th className="px-3 py-2">Total Spent</th>
									<th className="px-3 py-2">Last Visit</th>
									<th className="px-3 py-2">Actions</th>
								</tr>
							</thead>
							<tbody>
								{customers.rows.map((customer: any) => (
									<tr
										key={customer.id}
										onClick={() => setSelectedCustomerId(customer.id)}
										className="cursor-pointer border-t border-[#2a2a35] hover:bg-[#2a2a35]/40"
									>
										<td className="px-3 py-2 text-[#f1f1f3]">
											{customer.name}
										</td>
										<td className="px-3 py-2 text-[#f1f1f3]">
											{customer.phone}
										</td>
										<td className="px-3 py-2 text-[#9ca3af]">
											{customer.email || "-"}
										</td>
										<td className="px-3 py-2 text-[#9ca3af]">
											{customer.totalRepairs || 0}
										</td>
										<td className="px-3 py-2 text-[#9ca3af]">
											{money(customer.totalSpent || 0)}
										</td>
										<td className="px-3 py-2 text-[#9ca3af]">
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
													className="rounded border border-[#2a2a35] px-2 py-0.5 text-[11px]"
												>
													Edit
												</button>
												<button
													type="button"
													onClick={(event) => {
														event.stopPropagation();
														if (
															!window.confirm(
																`Delete customer "${customer.name}"?`,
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
														}, "Customer deleted.");
													}}
													className="rounded border border-[#ef4444]/50 px-2 py-0.5 text-[11px] text-[#ef4444]"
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
						page={customers.page}
						totalPages={customers.totalPages}
						onPageChange={(nextPage) =>
							setCustomerQuery((prev: any) => ({ ...prev, page: nextPage }))
						}
					/>
				</div>
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<h3 className="mb-2 text-sm font-semibold text-[#f1f1f3]">
						Customer Profile
					</h3>
					{selectedCustomer ? (
						<div className="space-y-2 text-xs">
							<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3">
								<p className="text-[#f1f1f3]">{selectedCustomer.name}</p>
								<p className="text-[#9ca3af]">{selectedCustomer.phone}</p>
								<p className="text-[#9ca3af]">
									{selectedCustomer.email || "-"}
								</p>
								<p className="text-[#9ca3af]">
									{selectedCustomer.address || "-"}
								</p>
								<button
									type="button"
									onClick={() => openEditCustomerModal(selectedCustomer)}
									className="mt-2 rounded border border-[#2a2a35] px-2 py-1 text-[11px]"
								>
									Edit Customer
								</button>
								<button
									type="button"
									onClick={() => {
										if (
											!window.confirm(
												`Delete customer "${selectedCustomer.name}"?`,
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
										}, "Customer deleted.");
									}}
									className="ml-2 mt-2 rounded border border-[#ef4444]/50 px-2 py-1 text-[11px] text-[#ef4444]"
								>
									Delete Customer
								</button>
							</div>
							<div>
								<p className="mb-1 font-medium text-[#f1f1f3]">
									Repair History
								</p>
								<div className="max-h-32 space-y-1 overflow-auto">
									{selectedCustomer.repairs?.map((repair: any) => (
										<div
											key={repair.id}
											className="rounded border border-[#2a2a35] bg-[#0f0f10] p-2"
										>
											{repair.ticketNumber} • {repair.status}
										</div>
									))}
								</div>
							</div>
							<div>
								<p className="mb-1 font-medium text-[#f1f1f3]">
									Purchase History
								</p>
								<div className="max-h-32 space-y-1 overflow-auto">
									{selectedCustomer.sales?.map((sale: any) => (
										<div
											key={sale.id}
											className="rounded border border-[#2a2a35] bg-[#0f0f10] p-2"
										>
											{sale.saleNumber} • {money(sale.finalAmount)}
										</div>
									))}
								</div>
							</div>
							<p className="text-[#f1f1f3]">
								Lifetime spend: {money(selectedCustomer.totalSpent || 0)}
							</p>
							<p className="text-[#9ca3af]">
								Loyalty points: {selectedCustomer.loyaltyPoints || 0}
							</p>
						</div>
					) : (
						<p className="text-xs text-[#6b7280]">
							Select a customer row to view profile.
						</p>
					)}
				</div>
			</div>
		</div>
	);
}

export default memo(CustomersPage);
