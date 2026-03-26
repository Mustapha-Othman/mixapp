import { memo, useEffect, useState } from "react";
import { cn } from "../../lib/utils";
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
const buttonClass =
	"rounded-none p-3 text-sm px-10 bg-white dark:bg-main-black dark:text-white text-black border-0 min-w-100";
const activeClass = "bg-main dark:bg-indigo-500 dark:text-white text-white";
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
			<div className="flex mx-auto flex-wrap gap-0 justify-center mb-10 mt-8 overflow-hidden rounded-lg w-fit">
				<button
					type="button"
					onClick={() => {
						setActiveTab("stock");
						setInventoryWorkspaceTab("stock");
					}}
					className={cn(buttonClass, activeTab === "stock" && activeClass)}
				>
					{t("nav.inventory")}
				</button>
				<button
					type="button"
					onClick={() => {
						setActiveTab("purchase-orders");
						setInventoryWorkspaceTab("purchase-orders");
					}}
					className={cn(
						buttonClass,
						activeTab === "purchase-orders" && activeClass,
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
