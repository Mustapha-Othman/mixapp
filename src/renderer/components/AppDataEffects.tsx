import { memo, useEffect, useRef } from "react";
import { useShallow } from "zustand/react/shallow";
import type { UserRole } from "../../types/database";
import { useCustomerStore } from "../stores/customerStore";
import { useInventoryStore } from "../stores/inventoryStore";
import { useOperationsStore } from "../stores/operationsStore";
import { useRepairStore } from "../stores/repairStore";

type AppDataEffectsProps = {
	isBootLoading: boolean;
	isAuthenticated: boolean;
	page: string;
	canViewRepairs: boolean;
	canViewPos: boolean;
	canViewExpenses: boolean;
	canViewReports: boolean;
	isAdmin: boolean;
	loadCustomers: () => Promise<void>;
	loadRepairs: () => Promise<void>;
	loadInventory: (pageSizeOverride?: number) => Promise<void>;
	loadSales: () => Promise<void>;
	loadInvoices: () => Promise<void>;
	loadExpenses: () => Promise<void>;
	loadReports: (force?: boolean) => Promise<void>;
	loadAuthUsers: (role?: UserRole | null) => Promise<void>;
	loadRepairDetail: (repairId: number) => Promise<void>;
	loadCustomerDetail: (customerId: number) => Promise<void>;
	loadInvoiceDetail: (invoiceId: number) => Promise<void>;
};

function AppDataEffects({
	isBootLoading,
	isAuthenticated,
	page,
	canViewRepairs,
	canViewPos,
	canViewExpenses,
	canViewReports,
	isAdmin,
	loadCustomers,
	loadRepairs,
	loadInventory,
	loadSales,
	loadInvoices,
	loadExpenses,
	loadReports,
	loadAuthUsers,
	loadRepairDetail,
	loadCustomerDetail,
	loadInvoiceDetail,
}: AppDataEffectsProps) {
	const { customerQuery, selectedCustomerId } = useCustomerStore(
		useShallow((state) => ({
			customerQuery: state.customerQuery,
			selectedCustomerId: state.selectedCustomerId,
		})),
	);
	const { repairQuery, selectedRepairId } = useRepairStore(
		useShallow((state) => ({
			repairQuery: state.repairQuery,
			selectedRepairId: state.selectedRepairId,
		})),
	);
	const inventoryQuery = useInventoryStore((state) => state.inventoryQuery);
	const {
		salesQuery,
		invoiceQuery,
		expenseQuery,
		reportTab,
		reportRange,
		selectedInvoiceId,
	} = useOperationsStore(
		useShallow((state) => ({
			salesQuery: state.salesQuery,
			invoiceQuery: state.invoiceQuery,
			expenseQuery: state.expenseQuery,
			reportTab: state.reportTab,
			reportRange: state.reportRange,
			selectedInvoiceId: state.selectedInvoiceId,
		})),
	);

	const loadersRef = useRef({
		loadCustomers,
		loadRepairs,
		loadInventory,
		loadSales,
		loadInvoices,
		loadExpenses,
		loadReports,
		loadAuthUsers,
		loadRepairDetail,
		loadCustomerDetail,
		loadInvoiceDetail,
	});
	loadersRef.current = {
		loadCustomers,
		loadRepairs,
		loadInventory,
		loadSales,
		loadInvoices,
		loadExpenses,
		loadReports,
		loadAuthUsers,
		loadRepairDetail,
		loadCustomerDetail,
		loadInvoiceDetail,
	};

	useEffect(() => {
		if (isBootLoading || !isAuthenticated || page !== "customers") {
			return;
		}
		void loadersRef.current.loadCustomers();
	}, [customerQuery, isBootLoading, isAuthenticated, page]);

	useEffect(() => {
		if (
			isBootLoading ||
			!isAuthenticated ||
			!canViewRepairs ||
			(page !== "repairs" && page !== "repair-detail")
		) {
			return;
		}
		void loadersRef.current.loadRepairs();
	}, [repairQuery, isBootLoading, isAuthenticated, canViewRepairs, page]);

	useEffect(() => {
		if (
			isBootLoading ||
			!isAuthenticated ||
			(page !== "inventory" && page !== "purchase-orders" && page !== "repair-detail")
		) {
			return;
		}
		void loadersRef.current.loadInventory();
	}, [inventoryQuery, isBootLoading, isAuthenticated, page]);

	useEffect(() => {
		if (isBootLoading || !isAuthenticated || !canViewPos || page !== "pos") {
			return;
		}
		void loadersRef.current.loadSales();
	}, [salesQuery, isBootLoading, isAuthenticated, canViewPos, page]);

	useEffect(() => {
		if (isBootLoading || !isAuthenticated || page !== "invoices") {
			return;
		}
		void loadersRef.current.loadInvoices();
	}, [invoiceQuery, isBootLoading, isAuthenticated, page]);

	useEffect(() => {
		if (isBootLoading || !isAuthenticated || !canViewExpenses || page !== "expenses") {
			return;
		}
		void loadersRef.current.loadExpenses();
	}, [expenseQuery, isBootLoading, isAuthenticated, canViewExpenses, page]);

	useEffect(() => {
		if (isBootLoading || !isAuthenticated || !canViewReports || page !== "reports") {
			return;
		}
		void loadersRef.current.loadReports();
	}, [
		page,
		reportTab,
		reportRange,
		isBootLoading,
		isAuthenticated,
		canViewReports,
	]);

	useEffect(() => {
		if (isBootLoading || !isAuthenticated || !isAdmin || page !== "settings") {
			return;
		}
		void loadersRef.current.loadAuthUsers("ADMIN");
	}, [page, isBootLoading, isAuthenticated, isAdmin]);

	useEffect(() => {
		if (selectedRepairId && isAuthenticated) {
			void loadersRef.current.loadRepairDetail(selectedRepairId);
		}
	}, [selectedRepairId, isAuthenticated]);

	useEffect(() => {
		if (selectedCustomerId && isAuthenticated) {
			void loadersRef.current.loadCustomerDetail(selectedCustomerId);
		}
	}, [selectedCustomerId, isAuthenticated]);

	useEffect(() => {
		if (selectedInvoiceId && isAuthenticated) {
			void loadersRef.current.loadInvoiceDetail(selectedInvoiceId);
		}
	}, [selectedInvoiceId, isAuthenticated]);

	return null;
}

export default memo(AppDataEffects);
