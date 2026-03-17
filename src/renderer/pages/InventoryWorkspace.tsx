import { memo, useEffect, useState } from "react";
import { useLang } from "../hooks/useLang";
import { useUiStore } from "../stores/uiStore";
import InventoryPage from "./Inventory";
import PurchaseOrdersPage from "./PurchaseOrders";

type InventoryWorkspaceTab = "stock" | "purchase-orders";

type InventoryWorkspacePageProps = {
	initialTab?: InventoryWorkspaceTab;
};

const cx = (...classes: Array<string | false | null | undefined>) =>
	classes.filter(Boolean).join(" ");

function InventoryWorkspacePage({
	initialTab = "stock",
}: InventoryWorkspacePageProps) {
	const { t } = useLang();
	const [activeTab, setActiveTab] = useState<InventoryWorkspaceTab>(initialTab);
	const setInventoryWorkspaceTab = useUiStore(
		(state) => state.setInventoryWorkspaceTab,
	);

	useEffect(() => {
		setActiveTab(initialTab);
		setInventoryWorkspaceTab(initialTab);
	}, [initialTab, setInventoryWorkspaceTab]);

	return (
		<div className="space-y-3">
			<div className="flex flex-wrap gap-2">
					<button
						type="button"
						onClick={() => {
							setActiveTab("stock");
							setInventoryWorkspaceTab("stock");
						}}
					className={cx(
						"rounded-md px-3 py-1 text-sm",
						activeTab === "stock"
							? "bg-[#6366f1] text-white"
							: "border border-[#2a2a35]",
					)}
				>
					{t("nav.inventory")}
				</button>
					<button
						type="button"
						onClick={() => {
							setActiveTab("purchase-orders");
							setInventoryWorkspaceTab("purchase-orders");
						}}
					className={cx(
						"rounded-md px-3 py-1 text-sm",
						activeTab === "purchase-orders"
							? "bg-[#6366f1] text-white"
							: "border border-[#2a2a35]",
					)}
				>
					{t("nav.purchaseOrders")}
				</button>
			</div>
			{activeTab === "stock" ? <InventoryPage /> : <PurchaseOrdersPage />}
		</div>
	);
}

export default memo(InventoryWorkspacePage);
