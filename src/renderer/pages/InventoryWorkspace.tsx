import {
	ArrowDownUp,
	CornerDownRight,
	CornerRightDown,
	Package,
} from "lucide-react";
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
	"rounded-none p-3 text-md! px-12 bg-transbarent rounded-xl dark:bg-main-black dark:text-white text-black border-0 w-fit font-bold! flex items-center gap-2";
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
			<div className="flex justify-end">
				<div className="flex gap-0 bg-white dark:bg-main-black p-2 flex-wrap gap-0 justify-center mb-4 overflow-hidden rounded-xl drop-shadow-lg w-fit">
					<button
						type="button"
						onClick={() => {
							setActiveTab("stock");
							setInventoryWorkspaceTab("stock");
						}}
						className={cn(buttonClass, activeTab === "stock" && activeClass)}
					>
						<Package />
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
						<ArrowDownUp />
						{t("nav.purchaseOrders")}
					</button>
				</div>
			</div>
			{activeTab === "stock" ? <InventoryPage /> : <PurchaseOrdersPage />}
		</div>
	);
}

export default memo(InventoryWorkspacePage);
