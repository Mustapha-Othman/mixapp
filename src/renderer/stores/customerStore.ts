import { create } from "zustand";
import type { ApiListResult, Customer } from "../../types/database";

type SortOrder = "asc" | "desc";

type StateUpdater<T> = T | ((previous: T) => T);

export type CustomerQueryState = {
	page: number;
	pageSize: number;
	search: string;
	sortBy: string;
	sortOrder: SortOrder;
};

const emptyResult = <T,>(): ApiListResult<T> => ({
	rows: [],
	total: 0,
	page: 1,
	pageSize: 25,
	totalPages: 1,
});

export const INITIAL_CUSTOMER_QUERY: CustomerQueryState = {
	page: 1,
	pageSize: 25,
	search: "",
	sortBy: "createdAt",
	sortOrder: "desc",
};

type CustomerStoreState = {
	customerQuery: CustomerQueryState;
	customers: ApiListResult<Customer>;
	selectedCustomerId: number | null;
	selectedCustomer: Customer | null;
	setCustomerQuery: (nextValue: StateUpdater<CustomerQueryState>) => void;
	setCustomers: (nextValue: ApiListResult<Customer>) => void;
	setSelectedCustomerId: (nextValue: number | null) => void;
	setSelectedCustomer: (nextValue: StateUpdater<Customer | null>) => void;
	resetCustomerStore: () => void;
};

export const useCustomerStore = create<CustomerStoreState>((set) => ({
	customerQuery: INITIAL_CUSTOMER_QUERY,
	customers: emptyResult<Customer>(),
	selectedCustomerId: null,
	selectedCustomer: null,
	setCustomerQuery: (nextValue) =>
		set((state) => ({
			customerQuery:
				typeof nextValue === "function"
					? nextValue(state.customerQuery)
					: nextValue,
		})),
	setCustomers: (nextValue) => set({ customers: nextValue }),
	setSelectedCustomerId: (nextValue) => set({ selectedCustomerId: nextValue }),
	setSelectedCustomer: (nextValue) =>
		set((state) => ({
			selectedCustomer:
				typeof nextValue === "function"
					? nextValue(state.selectedCustomer)
					: nextValue,
		})),
	resetCustomerStore: () =>
		set({
			customerQuery: INITIAL_CUSTOMER_QUERY,
			customers: emptyResult<Customer>(),
			selectedCustomerId: null,
			selectedCustomer: null,
		}),
}));
