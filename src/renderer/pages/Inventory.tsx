import JsBarcode from "jsbarcode";
import { memo, useEffect, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import Modal from "../components/Modal";
import Pager from "../components/Pager";
import StatusBadge from "../components/StatusBadge";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useFormsStore } from "../stores/formsStore";
import { useInventoryStore } from "../stores/inventoryStore";
import { useOperationsStore } from "../stores/operationsStore";
import { toFileImageSrc } from "../utils/fileImageSrc";

function InventoryPage() {
	const barcodeCanvasRef = useRef<HTMLCanvasElement | null>(null);
	const [labelItem, setLabelItem] = useState<any>(null);
	const { inventoryQuery, setInventoryQuery, inventory } = useInventoryStore(
		useShallow((state) => ({
			inventoryQuery: state.inventoryQuery,
			setInventoryQuery: state.setInventoryQuery,
			inventory: state.inventory,
		})),
	);
	const { bootstrap, suppliers } = useOperationsStore(
		useShallow((state) => ({
			bootstrap: state.bootstrap,
			suppliers: state.suppliers,
		})),
	);
	const { editingInventoryId } = useFormsStore(
		useShallow((state) => ({
			editingInventoryId: state.editingInventoryId,
		})),
	);

	const {
		openCreateInventoryModal,
		money,
		runTask,
		api,
		loadInventory,
		refreshLowStock,
		openEditInventoryModal,
		closeInventoryModal,
	} = useAppActionsStore(
		useShallow((state) => ({
			openCreateInventoryModal: state.actions.openCreateInventoryModal,
			money: state.actions.money,
			runTask: state.actions.runTask,
			api: state.actions.api,
			loadInventory: state.actions.loadInventory,
			refreshLowStock: state.actions.refreshLowStock,
			openEditInventoryModal: state.actions.openEditInventoryModal,
			closeInventoryModal: state.actions.closeInventoryModal,
		})),
	);

	useEffect(() => {
		if (!labelItem || !barcodeCanvasRef.current) {
			return;
		}
		const sourceCode = labelItem.barcode || labelItem.sku;
		if (!sourceCode) {
			return;
		}
		try {
			JsBarcode(barcodeCanvasRef.current, sourceCode, {
				format: sourceCode.length === 13 ? "EAN13" : "CODE128",
				width: 2,
				height: 50,
				displayValue: true,
				fontSize: 14,
				margin: 8,
			});
		} catch {
			// Keep modal open and let user close it.
		}
	}, [labelItem]);

	if (!bootstrap) {
		return null;
	}

	return (
		<div className="space-y-4 animate-page">
			<div className="flex flex-wrap items-center gap-2">
				<select
					value={inventoryQuery.category}
					onChange={(event) =>
						setInventoryQuery((prev: any) => ({ ...prev, page: 1, category: event.target.value }))
					}
					className="rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1 text-xs"
				>
					<option value="">All categories</option>
					{bootstrap.enums.inventoryCategory.map((category: string) => (
						<option key={category} value={category}>
							{category}
						</option>
					))}
				</select>
				<select
					value={inventoryQuery.type}
					onChange={(event) =>
						setInventoryQuery((prev: any) => ({ ...prev, page: 1, type: event.target.value }))
					}
					className="rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1 text-xs"
				>
					<option value="">All types</option>
					{bootstrap.enums.inventoryType.map((type: string) => (
						<option key={type} value={type}>
							{type}
						</option>
					))}
				</select>
				<select
					value={inventoryQuery.supplierId}
					onChange={(event) =>
						setInventoryQuery((prev: any) => ({ ...prev, page: 1, supplierId: event.target.value }))
					}
					className="rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1 text-xs"
				>
					<option value="">All suppliers</option>
					{suppliers.rows.map((supplier: any) => (
						<option key={supplier.id} value={supplier.id}>
							{supplier.name}
						</option>
					))}
				</select>
				<button
					type="button"
					onClick={() =>
						void runTask(async () => {
							const result = await api.inventory.importCsv();
							if (!result || result.cancelled) {
								return;
							}
							await Promise.all([loadInventory(), refreshLowStock()]);
						}, "Inventory CSV imported.")
					}
					className="rounded-md border border-[#2a2a35] px-3 py-1.5 text-xs"
				>
					Import CSV
				</button>
				<button
					type="button"
					onClick={() =>
						void runTask(
							() => api.inventory.exportCsv().then(() => undefined),
							"Inventory exported to CSV.",
						)
					}
					className="rounded-md border border-[#2a2a35] px-3 py-1.5 text-xs"
				>
					Export CSV
				</button>
				<button
					type="button"
					onClick={openCreateInventoryModal}
					className="ml-auto rounded-md bg-[#6366f1] px-3 py-1.5 text-xs font-medium text-white"
				>
					Add Item
				</button>
			</div>

			<div className="overflow-hidden rounded-xl border border-[#2a2a35] bg-[#1a1a1f]">
				<div className="max-h-[58vh] overflow-auto">
					<table className="w-full text-left text-xs">
						<thead className="bg-[#0f0f10] text-[#9ca3af]">
							<tr>
								<th className="px-3 py-2">SKU</th>
								<th className="px-3 py-2">Image</th>
								<th className="px-3 py-2">Name</th>
								<th className="px-3 py-2">Category</th>
								<th className="px-3 py-2">Brand</th>
								<th className="px-3 py-2">Stock Qty</th>
								<th className="px-3 py-2">Min Qty</th>
								<th className="px-3 py-2">Cost</th>
								<th className="px-3 py-2">Sell</th>
								<th className="px-3 py-2">Status</th>
								<th className="px-3 py-2">Barcode</th>
								<th className="px-3 py-2">Adjust</th>
								<th className="px-3 py-2">Actions</th>
							</tr>
						</thead>
						<tbody>
								{inventory.rows.map((item: any) => (
									<tr key={item.id} className="border-t border-[#2a2a35]">
										<td className="px-3 py-2 text-[#f1f1f3]">{item.sku}</td>
										<td className="px-3 py-2">
											{item.imagePath ? (
												<img
													src={toFileImageSrc(item.imagePath) || undefined}
													alt={item.name}
													className="h-10 w-10 rounded-md border border-[#2a2a35] object-cover"
												/>
											) : (
												<div className="h-10 w-10 rounded-md border border-dashed border-[#2a2a35]" />
											)}
										</td>
										<td className="px-3 py-2 text-[#f1f1f3]">{item.name}</td>
									<td className="px-3 py-2 text-[#9ca3af]">{item.category}</td>
									<td className="px-3 py-2 text-[#9ca3af]">{item.brand || "-"}</td>
									<td className="px-3 py-2 text-[#f1f1f3]">{item.quantity}</td>
									<td className="px-3 py-2 text-[#9ca3af]">{item.minQuantity}</td>
									<td className="px-3 py-2 text-[#9ca3af]">{money(item.costPrice)}</td>
									<td className="px-3 py-2 text-[#9ca3af]">{money(item.sellPrice)}</td>
									<td className="px-3 py-2">
										<StatusBadge value={item.stockStatus || "OK"} />
									</td>
									<td className="px-3 py-2">
										<button
											type="button"
											onClick={() => setLabelItem(item)}
											className="rounded border border-[#2a2a35] px-2 py-0.5 text-[11px]"
										>
											Label
										</button>
									</td>
									<td className="px-3 py-2">
										<div className="flex gap-1">
											<button
												type="button"
												onClick={() =>
													void runTask(async () => {
														await api.inventory.adjustStock(
															item.id,
															1,
															"RECEIVED_SHIPMENT",
															"Manual inline increment",
														);
														await Promise.all([loadInventory(), refreshLowStock()]);
													}, "Stock increased.")
												}
												className="rounded border border-[#2a2a35] px-2 py-0.5"
											>
												+1
											</button>
											<button
												type="button"
												onClick={() =>
													void runTask(async () => {
														await api.inventory.adjustStock(
															item.id,
															-1,
															"MANUAL_CORRECTION",
															"Manual inline decrement",
														);
														await Promise.all([loadInventory(), refreshLowStock()]);
													}, "Stock decreased.")
												}
												className="rounded border border-[#2a2a35] px-2 py-0.5"
											>
												-1
											</button>
										</div>
									</td>
									<td className="px-3 py-2">
										<div className="flex gap-1">
											<button
												type="button"
												onClick={() => openEditInventoryModal(item)}
												className="rounded border border-[#2a2a35] px-2 py-0.5 text-[11px]"
											>
												Edit
											</button>
											<button
												type="button"
												onClick={() => {
													if (!window.confirm(`Delete item "${item.name}" (${item.sku})?`)) {
														return;
													}
													void runTask(async () => {
														await api.inventory.delete(item.id);
														if (editingInventoryId === item.id) {
															closeInventoryModal();
														}
														await Promise.all([loadInventory(), refreshLowStock()]);
													}, "Inventory item deleted.");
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
					page={inventory.page}
					totalPages={inventory.totalPages}
					onPageChange={(nextPage) =>
						setInventoryQuery((prev: any) => ({ ...prev, page: nextPage }))
					}
				/>
			</div>

			<Modal
				title="Barcode Label"
				open={Boolean(labelItem)}
				onClose={() => setLabelItem(null)}
			>
				<div className="space-y-3 text-xs">
					<p className="text-[#f1f1f3]">
						{labelItem?.name} ({labelItem?.sku})
					</p>
					<div className="rounded border border-[#2a2a35] bg-white p-4">
						<canvas ref={barcodeCanvasRef} />
					</div>
					<button
						type="button"
						onClick={() => {
							void api.inventory
								.barcodePrinted({
									inventoryItemId: labelItem?.id || null,
									name: labelItem?.name || null,
									sku: labelItem?.sku || null,
									barcode: labelItem?.barcode || null,
								})
								.catch(() => undefined)
								.finally(() => {
									window.print();
								});
						}}
						className="rounded border border-[#2a2a35] px-3 py-1"
					>
						Print Label
					</button>
				</div>
			</Modal>
		</div>
	);
}

export default memo(InventoryPage);
