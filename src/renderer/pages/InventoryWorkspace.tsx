import { ArrowDownUp, Package } from "lucide-react";
import { memo, useEffect, useState } from "react";
import { cn } from "../../lib/utils";
import { useLang } from "../hooks/useLang";
import { useAuthStore } from "../stores/authStore";
import { useUiStore } from "../stores/uiStore";
import InventoryPage from "./Inventory";
import PurchaseOrdersPage from "./PurchaseOrders";

type InventoryWorkspaceTab = "stock" | "purchase-orders";

type InventoryWorkspacePageProps = {
	initialTab?: InventoryWorkspaceTab;
};

const buttonClass =
	"inline-flex min-h-10 items-center justify-center gap-2 rounded-md px-4 py-2 font-bold text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/60";
const activeClass = "bg-main text-white shadow-sm";
function InventoryWorkspacePage({ initialTab = "stock" }: InventoryWorkspacePageProps) {
	const { t } = useLang();
	const isCashier = useAuthStore((state) => state.authSession.user?.role === "CASHIER");
	const [activeTab, setActiveTab] = useState<InventoryWorkspaceTab>(initialTab);
	const setInventoryWorkspaceTab = useUiStore((state) => state.setInventoryWorkspaceTab);

	useEffect(() => {
		const nextTab = isCashier ? "stock" : initialTab;
		setActiveTab(nextTab);
		setInventoryWorkspaceTab(nextTab);
	}, [initialTab, isCashier, setInventoryWorkspaceTab]);

	return (
		<div className="space-y-3">
			<div className="flex justify-start">
				<div
					className="inline-flex w-fit items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 shadow-sm dark:border-[#2a2a35] dark:bg-[#15161a]"
					role="tablist"
					aria-label={t("nav.inventory")}
				>
					<button
						type="button"
						role="tab"
						aria-selected={activeTab === "stock"}
						onClick={() => {
							setActiveTab("stock");
							setInventoryWorkspaceTab("stock");
						}}
						className={cn(
							buttonClass,
							activeTab === "stock"
								? activeClass
								: "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-[#20212a]",
						)}
					>
						<Package className="size-4" />
						{t("nav.inventory")}
					</button>
					{!isCashier ? (
						<button
							type="button"
							role="tab"
							aria-selected={activeTab === "purchase-orders"}
							onClick={() => {
								setActiveTab("purchase-orders");
								setInventoryWorkspaceTab("purchase-orders");
							}}
							className={cn(
								buttonClass,
								activeTab === "purchase-orders"
									? activeClass
									: "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-[#20212a]",
							)}
						>
							<ArrowDownUp className="size-4" />
							{t("nav.purchaseOrders")}
						</button>
					) : null}
				</div>
			</div>
			{activeTab === "stock" || isCashier ? <InventoryPage /> : <PurchaseOrdersPage />}
		</div>
	);
}

export default memo(InventoryWorkspacePage);
